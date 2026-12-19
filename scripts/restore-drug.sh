#!/bin/bash
# Run with one argument: DRUG repository. No deployment env or live volumes.
set -euo pipefail
lab=$(mktemp -d)
trap 'rm -rf -- "$lab"' EXIT
git -C "$1" rev-parse HEAD
git -C "$1" archive HEAD:backend app/models | tar -x -C "$lab"
runtime=drug-backend:rod-before-20261218T155901
pg=codex/trivy3-pgvector-gosu:20261025
docker image inspect -f '{{.Id}}' "$runtime" "$pg"
docker run --rm -i --network none --read-only --pull never --tmpfs /tmp -v "$lab:/schema:ro" -w /schema --entrypoint python "$runtime" -B - > "$lab/ddl.sql" <<'PY'
import sys,types
from sqlalchemy import create_mock_engine
from sqlalchemy.orm import DeclarativeBase
db = sys.modules["app.database"] = types.ModuleType("app.database")
class Base(DeclarativeBase):
    pass
db.Base=Base
import app.models
def ddl(sql,*args,**kwargs):
    print(str(sql.compile(dialect=engine.dialect))+';')
engine=create_mock_engine("postgresql://",ddl)
print("CREATE EXTENSION IF NOT EXISTS vector;")
Base.metadata.create_all(engine,checkfirst=False)
PY
chmod 755 "$lab"
chmod 644 "$lab/ddl.sql"
docker run --rm -i --pull never --network none --user postgres --read-only --tmpfs /tmp:mode=1777 -v "$lab/ddl.sql:/ddl.sql:ro" --entrypoint bash "$pg" -seu <<'SH'
set -o pipefail
cd /tmp
export PGHOST=/tmp PGDATABASE=postgres
start_db(){
 initdb -D "$1" -A trust --no-locale -E UTF8 >/dev/null
 pg_ctl -D "$1" -o "-k /tmp -c listen_addresses=''" -l /tmp/log -w start
}
start_db /tmp/primary
psql -X -v ON_ERROR_STOP=1 -qf /ddl.sql
mkdir blobs
printf 'fixture 19-12' >blobs/letter.txt
psql -X -v ON_ERROR_STOP=1 <<'SQL'
INSERT INTO users(id,email,password_hash,display_name,language,created_at) VALUES
('00000000-0000-4000-8000-000000000001','lab@example.invalid','disabled','Fixture','ru',now());
INSERT INTO conversations(id,user_id,room,started_at,last_message_at,is_forgotten)
SELECT gen_random_uuid(),id,'demo',now(),now(),false FROM users;
INSERT INTO messages(id,conversation_id,role,content,created_at)
SELECT gen_random_uuid(),id,'user','Synthetic '||i,now() FROM conversations CROSS JOIN generate_series(1,100) i;
INSERT INTO file_attachments(r2_key,original_name,mime_type,size_bytes,uploaded_by_email,message_id)
SELECT 'letter.txt','letter.txt','text/plain',13,u.email,m.id FROM users u JOIN conversations c ON c.user_id=u.id JOIN messages m ON m.conversation_id=c.id WHERE m.content='Synthetic 77';
SQL
summary(){
 psql -XAt -v ON_ERROR_STOP=1 -c "SELECT count(*) FROM pg_tables WHERE schemaname='public'; SELECT count(*) FROM messages; SELECT m.content,a.r2_key,a.size_bytes FROM users u JOIN conversations c ON u.id=c.user_id JOIN messages m ON m.conversation_id=c.id JOIN file_attachments a ON a.message_id=m.id AND u.email=a.uploaded_by_email;"
}
summary >expected
grep -qx '100' expected
grep -qx 'Synthetic 77|letter.txt|13' expected
psql -XAtc 'SELECT * FROM messages ORDER BY id' | sha256sum >rows
sha256sum blobs/letter.txt >objects
pg_dump -Fc -f snapshot
tar -cf files.tar blobs
pg_ctl -D primary -w stop
begin=$(date +%s%3N)
start_db /tmp/recovery
pg_restore --exit-on-error -d postgres snapshot
mkdir restored
tar -xf files.tar -C restored
(cd restored && sha256sum -c ../objects)
summary >actual
diff expected actual
psql -XAtc 'SELECT * FROM messages ORDER BY id' | sha256sum -c rows
echo "tables=$(head -1 actual) messages=100 attachment=1 restore_ms=$(($(date +%s%3N)-begin))"
pg_ctl -D recovery -w stop
SH
