// Offline portrait animation. RGB24 800x1000 in, 150 RGB24 frames at 30 fps out.
// Source geometry refers to public/img/adam-800.jpg. Recalibrate for new portraits.
#include <algorithm>
#include <cmath>
#include <cstdio>
using namespace std;
constexpr int W=800,H=1000;
unsigned char src[H][W][3],frame[H][W][3];
double sq(double a){return a*a;}
double smooth(double x){x=clamp(x,0.,1.);return x*x*(3-2*x);}
double ramp(double t,double a,double b){return smooth((t-a)/(b-a));}
double blink(double t){
    return ramp(t,0,.086)*(1-ramp(t,.117,.285));
}
struct Eye {
    double x, y, tilt, radius;
    double upper[9],lower[9];
    double contour(const double *p,double u) const {
        double a=clamp((u+1)*4,0.,7.9999);
        int i=int(a);
        return p[i]+(a-i)*(p[i+1]-p[i]);
    }
};
const Eye eyes[]={
    {303,380,1,41,{386,380,375,372,372,373,377,383,390},
                    {386,389,391,393,393,392,390,389,390}},
    {483,378,-1,41,{390,383,376,372,370,370,372,376,382},
                     {390,387,387,388,389,389,388,385,382}}
};
void render(double t){
    double smile=ramp(t,.53,1.86)-.38*ramp(t,2.62,4.85);
    double notice=ramp(t,.08,.4)*(1-ramp(t,.57,1.53));
    double gaze=3.2*ramp(t,.04,.12)*(1-ramp(t,.18,.29))
                 -.78*ramp(t,2.25,2.33)*(1-ramp(t,2.63,2.72));
    double breath=sin(3.14159*t/5);
    for(int j=0;j<H;j++) for(int i=0;i<W;i++){
        if(i<148||i>636||j<135||j>751){copy_n(src[j][i],3,frame[j][i]);continue;}
        double x=i,y=j,shade=1;
        // Subtle nod. Lift the outer lips and cheeks together, with a slight onset asymmetry.
        double face=exp(-sq((x-395)/173)-sq((y-456)/232));
        y-=face*(1.65*breath+1.15*notice);
        double side=x<396?-1:1;
        double s=smile*(side<0?1:.91);
        double corner=exp(-sq((x-(396+side*74))/44)-sq((y-585)/39));
        double cheek=exp(-sq((x-(396+side*116))/65)-sq((y-468)/70));
        x-=side*s*(5.3*corner+1.75*cheek);
        y+=s*(8.1*corner+3.55*cheek);
        shade+=s*(.032*cheek-.047*corner);
        if(y>298&&y<440){
            const Eye &eye=eyes[side>0];
            double u=(x-eye.x)/eye.radius;
            double brow=exp(-sq(u/1.38)-sq((y-eye.y+35)/14));
            y+=brow*(2.45*notice+.56*smile);
            double dt=t-(side>0?.009:0.);
            double shut=blink(dt-.54)+blink(dt-3.81);
            if(abs(u)<1.12){
                double top=eye.contour(eye.upper,u),bottom=eye.contour(eye.lower,u);
                double span=max(0.,bottom-top);
                double fade=smooth((1-abs(u))/.22);
                double close=shut+.055*smile*(1-shut);
                // Eyelids travel around the eyeball. The upper lid covers the iris,
                // preserving the pupil and catchlight until the lash line crosses them.
                double arc=sqrt(max(0.,1-u*u));
                double down=close*span*.83, up=close*span*.17;
                double lash=top+down;
                if(y<lash){
                    double h=lash-y;
                    double travel=down*(1-smooth((h-2)/(19+down)));
                    y-=travel;
                    shade*=1+close*arc*(.11*exp(-sq((h-7)/5))-.13*exp(-sq(h/2)));
                } else if(y>bottom-up){
                    y+=up*(1-smooth((y-bottom+up)/16));
                } else {
                    double iris=fade*smooth((y-lash)/2)*smooth((bottom-up-y)/2);
                    x-=gaze*iris;
                    y-=(.5*gaze+.25*notice)*iris;
                }
                if(y>=top-4 && y<=bottom+2)
                    shade*=1-.17*shut*arc*exp(-sq((j-lash)/1.8));
            }
        }
        int a=int(x),b=int(y);
        double dx=x-a,dy=y-b;
        for(int c=0;c<3;c++){
            double m=src[b][a][c]*(1-dx)+src[b][a+1][c]*dx;
            double n=src[b+1][a][c]*(1-dx)+src[b+1][a+1][c]*dx;
            frame[j][i][c]=clamp(int((m+(n-m)*dy)*shade+.5),0,255);
        }
    }
}
int main(){
    if(fread(src,1,sizeof src,stdin)!=sizeof src)return 1;
    for(int f=0;f<150;f++){
        render(f/30.);
        if(fwrite(frame,1,sizeof frame,stdout)!=sizeof frame)return 2;
    }
}
