/* AX-12 miniature software rasterizer. No libraries, imports, network or threads.
 * Compile: zig cc -target wasm32-freestanding -O3 -nostdlib -ffast-math \
 *   -Wl,--no-entry -Wl,--export=draw -Wl,--export=__heap_base \
 *   -Wl,--export-memory -Wl,--strip-all raster.c -o raster.wasm
 * Geometry: position Q10.6, signed normal, material index, 2 baked AO states.
 * Shading: preintegrated studio reflection maps with interpolated normals.
 */
typedef unsigned char byte;
typedef unsigned int rgba;
typedef unsigned short idx;
typedef struct { short x,y,z; signed char nx,ny,nz; byte material,a,b; } Vertex;
typedef struct { float x,y,z,u,v,ao; } Projected;
static inline int imin(int a,int b){return a<b?a:b;}
static inline int imax(int a,int b){return a>b?a:b;}
static inline unsigned sat(unsigned a){return a>255?255:a;}
static inline float low(float a,float b,float c){
  float d=a<b?a:b;return d<c?d:c;
}
static inline float high(float a,float b,float c){
  float d=a>b?a:b;return d>c?d:c;
}
// Interpolate the reflection map at the true normal instead of quantising
// specular highlights. Packed RB/G pairs, eight fractional bits per axis.
static inline rgba mixRGB(rgba a, rgba b, unsigned t) {
  const unsigned rb=0x00ff00ffu;
  return (((a&rb)*(256-t)+(b&rb)*t+0x00800080u)>>8&rb)
    | (((a&0xff00u)*(256-t)+(b&0xff00u)*t+0x8000u)>>8&0xff00u);
}
static inline rgba shade(const rgba *lut,float u,float v){
  const int x=imin(imax((int)(u*256),0),65279), y=imin(imax((int)(v*256),0),65279);
  const rgba *p=lut+(y&~255)+(x>>8);
  return mixRGB(mixRGB(p[0],p[1],x&255),mixRGB(p[256],p[257],x&255),y&255);
}
// A strip of subpixels is sufficient: even at 2x DPR the multisampling
// buffer remains bounded and we never allocate a full supersampled image.
static void tile(int w,int h,rgba *out,byte *id,float *depth,
          int objects,float *matrix,const Vertex *pos,const idx *indices,
          const rgba *studio,Projected *projected,float unit,int spot,int n,int y0){
  const int pixels=w*h;
  for (int i=0;i<pixels;i++){out[i]=0;id[i]=0;depth[i]=-1e8f;}
  for(int o=0;o<objects;o++,matrix+=16){
    const int nv=(int)matrix[12], nt=(int)matrix[13];
    const float blend=matrix[14], brightness=matrix[15];
    if(brightness==0){pos+=nv;indices+=nt*3;continue;}
    for(int j=0;j<nv;j++){
      const Vertex p=pos[j];
      float x=p.x,y=p.y,z=p.z;
      float nx=p.nx,ny=p.ny,nz=p.nz;
      projected[j]=(Projected){
        (matrix[0]*x+matrix[1]*y+matrix[2]*z)*unit+matrix[9]*n-.5f,
        (matrix[3]*x+matrix[4]*y+matrix[5]*z)*(-unit)+matrix[10]*n-y0-.5f,
        matrix[6]*x+matrix[7]*y+matrix[8]*z+matrix[11],
        127.5f+.995f*(matrix[0]*nx+matrix[1]*ny+matrix[2]*nz),
        127.5f-.995f*(matrix[3]*nx+matrix[4]*ny+matrix[5]*nz),
        (91.f+.647f*(p.a+(p.b-p.a)*blend))*brightness
      };
    }
    for(int f=0;f<nt;f++,indices+=3){
      const Projected a=projected[indices[0]], b=projected[indices[1]], c=projected[indices[2]];
      const float x1=b.x-a.x,y1=b.y-a.y,x2=c.x-a.x,y2=c.y-a.y;
      const float det=x1*y2-y1*x2;
      if(det>=-.00001f)continue;
      const int left=imax(0,(int)low(a.x,b.x,c.x)),right=imin(w-1,(int)high(a.x,b.x,c.x));
      const int top=imax(0,(int)low(a.y,b.y,c.y)),bottom=imin(h-1,(int)high(a.y,b.y,c.y));
      if(right<left||bottom<top)continue;
      // Do not shade subpixel triangles whose bounds do not cross any
      // pixel centre. Avoids work on the close-packed teeth and threads.
      if(n==1&&(low(a.x,b.x,c.x)>right+.001f||low(a.y,b.y,c.y)>bottom+.001f))continue;
      const int mat=pos[indices[0]].material;
      const rgba *lut=studio+(mat<<16);
      const float inv=1.f/det;
      const float dx1=y2*inv,dx2=-y1*inv,dy1=-x2*inv,dy2=x1*inv;
      const float start1=(left-a.x)*dx1,start2=(left-a.x)*dx2;
      const float dz1=b.z-a.z,dz2=c.z-a.z,du1=b.u-a.u,du2=c.u-a.u;
      const float dv1=b.v-a.v,dv2=c.v-a.v,da1=b.ao-a.ao,da2=c.ao-a.ao;
      // Intersect long, thin triangles with each scanline. Avoid walking
      // the entire bounding box of a single thread or a chamfer at macro zoom.
      const int clip=right-left>12 && (right-left)*(bottom-top)>-det*2.f;
      const float dx3=-dx1-dx2;
      const float r1=dx1?-1.f/dx1:0, r2=dx2?-1.f/dx2:0, r3=dx3?-1.f/dx3:0;
      for(int y=top;y<=bottom;y++){
        float t=start1+(y-a.y)*dy1,s=start2+(y-a.y)*dy2;
        int begin=left,end=right;
        if(clip){
          const float a1=t*r1,a2=s*r2,a3=(1.f-s-t)*r3;
          float lo=0,hi=(float)(right-left);
          if(dx1>0&&a1>lo)lo=a1; if(dx1<0&&a1<hi)hi=a1;
          if(dx2>0&&a2>lo)lo=a2; if(dx2<0&&a2<hi)hi=a2;
          if(dx3>0&&a3>lo)lo=a3; if(dx3<0&&a3<hi)hi=a3;
          if(lo>hi+1.f)continue;
          begin=imax(left,left+(int)lo-1);
          end=imin(right,left+(int)hi+1);
          t+=(begin-left)*dx1; s+=(begin-left)*dx2;
        }
        int p=y*w+begin;
        for(int x=begin;x<=end;x++,p++,t+=dx1,s+=dx2){
          if(s<-.00001f||t<-.00001f||s+t>1.00001f)continue;
          const float z=a.z+t*dz1+s*dz2;
          if(z<=depth[p])continue;
          depth[p]=z;
          id[p]=(byte)(o+1);
          const float u=a.u+t*du1+s*du2,v=a.v+t*dv1+s*dv2;
          // The still pass interpolates the complete radiance field.
          // Interactive motion samples the nearest texel at full geometry.
          const rgba clr=n==1?lut[(imin(255,imax(0,(int)(v+.5f)))<<8)+imin(255,imax(0,(int)(u+.5f)))]:shade(lut,u,v);
          // No screen-space noise: the surface must stay fixed to the part.
          const int l=(int)(a.ao+t*da1+s*da2+.5f);
          unsigned r=((clr&255)*l)>>8,g=(((clr>>8)&255)*l)>>8,bl=(((clr>>16)&255)*l)>>8;
          if(brightness>1.01f){r+=5;g+=4;bl+=3;}
          out[p]=0xff000000u+(sat(bl)<<16)+(sat(g)<<8)+sat(r);
        }
      }
    }
    pos+=nv;
  }
  if(spot){
    for(int y=1;y<h-1;y++){
      for(int x=1;x<w-1;x++){
        int i=y*w+x,k=id[i];
        if(k&&matrix[(k-objects-1)*16+15]>1.01f && (id[i-1]!=k||id[i+1]!=k||id[i-w]!=k||id[i+w]!=k)){
          out[i]=0xffa3d9ff;
        }
      }
    }
  }
}

// Box-filter premultiplied coverage in approximately linear light (gamma 2).
// Preserve a representative object ID separately from the visible RGB, so
// subpixel edges and thin screws remain selectable without colour picking.
static void resolve(int w,int h,int n,const rgba *rgb,const byte *ids,
                    rgba *out,byte *mask){
  const int stride=w*n,count=n*n;
  for(int y=0;y<h;y++)for(int x=0;x<w;x++){
    const int start=y*n*stride+x*n,k=y*w+x;
    unsigned red=0,green=0,blue=0,covered=0;
    byte key=ids[start+(n/2)*(stride+1)];
    for(int i=0;i<n;i++)for(int j=0;j<n;j++){
      const int p=start+i*stride+j;
      const rgba color=rgb[p];
      if(!color)continue;
      const unsigned r=color&255,g=(color>>8)&255,b=(color>>16)&255;
      red+=r*r;green+=g*g;blue+=b*b;
      if(!key)key=ids[p];
      covered++;
    }
    mask[k]=key;
    if(!covered){out[k]=0;continue;}
    const float inv=1.f/covered;
    const unsigned r=(unsigned)(__builtin_sqrtf(red*inv)+.5f);
    const unsigned g=(unsigned)(__builtin_sqrtf(green*inv)+.5f);
    const unsigned b=(unsigned)(__builtin_sqrtf(blue*inv)+.5f);
    const unsigned alpha=(255*covered+count/2)/count;
    out[k]=(alpha<<24)|(b<<16)|(g<<8)|r;
  }
}
void draw(int w,int h,rgba *out,byte *id,float *depth,
          int objects,float *matrix,const Vertex *pos,const idx *indices,
          const rgba *studio,Projected *projected,float unit,int spot,
          int n,int budget,rgba *scratch,byte *keys){
  // Keep one overlap row above and below so selection contours remain
  // continuous across strip boundaries. The 1x interaction path resolves
  // directly to the canvas in a single pass.
  if(n==1&&w*h<=budget){
    tile(w,h,out,id,depth,objects,matrix,pos,indices,studio,projected,unit,spot,1,0);
    return;
  }
  const int rows=imax(1,budget/(w*n*n)-2);
  for(int y=0;y<h;y+=rows){
    const int block=imin(rows,h-y),prev=spot&&y>0,next=spot&&y+block<h;
    const int stride=w*n*n;
    tile(w*n,(block+prev+next)*n,scratch,keys,depth,objects,matrix,pos,indices,
         studio,projected,unit*n,spot,n,(y-prev)*n);
    resolve(w,block,n,scratch+prev*stride,keys+prev*stride,out+y*w,id+y*w);
  }
}
