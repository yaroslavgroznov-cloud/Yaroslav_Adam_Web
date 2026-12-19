// Offline portrait animation. RGB24 800x1000 in, seamless 36 s at 30 fps out.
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
    auto pulse=[t](double start,double rise,double hold,double fall){
        return ramp(t,start,start+rise)*(1-ramp(t,start+rise+hold,start+rise+hold+fall));
    };
    double phase=2*acos(-1.)*t/36;
    double smile=.27+.07*sin(3*phase)+.68*pulse(.53,1.33,.76,2.23)
        +.35*pulse(7.4,1.9,.38,2.6)+.58*pulse(14.7,1.52,1.3,3.8)
        +.30*pulse(22.2,1.22,.41,2.34)+.56*pulse(28.4,2.12,1.16,3.7);
    double notice=pulse(.08,.32,.17,.96)+.54*pulse(13.9,.44,.11,.84)+.43*pulse(27.7,.36,.3,1.1);
    double gaze=2.65*pulse(.04,.08,.06,.11)-.78*pulse(2.25,.08,.3,.09)
        +1.45*pulse(8.13,.09,.42,.13)-1.72*pulse(13.6,.09,.21,.11)
        +.93*pulse(17.3,.11,.52,.14)-1.41*pulse(24.7,.1,.28,.13)
        +1.76*pulse(29.1,.09,.18,.12)-.83*pulse(33.7,.09,.45,.12);
    // Eight breaths with a changing period and a slower exhale.
    double cycle=8*phase+.48*sin(3*phase)+.26*sin(phase);
    double breath=(.5-.5*cos(cycle+.23*(1-cos(cycle))))*(.91+.09*sin(2*phase));
    double closure[2]={};
    int n=0;
    for(double at:{.54,3.81,8.68,10.94,16.32,19.65,20.14,24.86,28.71,34.15}){
        double speed=1+.1*sin(++n*2.4);
        for(int i=0;i<2;++i)closure[i]+=blink((t-at-i*.009)*speed);
    }
    for(int j=0;j<H;j++) for(int i=0;i<W;i++){
        if(i==0||j==0||i>=W-2||j>=H-2){copy_n(src[j][i],3,frame[j][i]);continue;}
        double x=i,y=j,shade=1;
        // Subtle nod. Lift the outer lips and cheeks together, with a slight onset asymmetry.
        double face=smooth((310-abs(x-395))/119)*smooth(y/61)*(1-smooth((y-674)/163));
        double chest=smooth((y-610-.27*abs(x-395))/113)*smooth((999-y)/76);
        y+=face*(1.66*breath-1.15*notice)+chest*4.6*breath;
        x-=chest*breath*(x-395)*.004*smooth(min(x,799-x)/42);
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
            double shut=closure[side>0];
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
    for(int f=0;f<1080;f++){
        render(f/30.);
        if(fwrite(frame,1,sizeof frame,stdout)!=sizeof frame)return 2;
    }
}
