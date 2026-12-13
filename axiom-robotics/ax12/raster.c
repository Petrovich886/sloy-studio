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
void draw(int w,int h,rgba *out,byte *id,float *depth,
          int objects,float *matrix,const Vertex *pos,const idx *indices,
          const rgba *studio,Projected *projected,float unit,int spot){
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
        (matrix[0]*x+matrix[1]*y+matrix[2]*z)*unit+matrix[9],
        (matrix[3]*x+matrix[4]*y+matrix[5]*z)*(-unit)+matrix[10],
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
      const int mat=pos[indices[0]].material;
      const rgba *lut=studio+(mat<<16);
      const float inv=1.f/det;
      const float dx1=y2*inv,dx2=-y1*inv,dy1=-x2*inv,dy2=x1*inv;
      const float start1=(left-a.x)*dx1,start2=(left-a.x)*dx2;
      const float dz1=b.z-a.z,dz2=c.z-a.z,du1=b.u-a.u,du2=c.u-a.u;
      const float dv1=b.v-a.v,dv2=c.v-a.v,da1=b.ao-a.ao,da2=c.ao-a.ao;
      for(int y=top;y<=bottom;y++){
        float t=start1+(y-a.y)*dy1,s=start2+(y-a.y)*dy2;
        int p=y*w+left;
        for(int x=left;x<=right;x++,p++,t+=dx1,s+=dx2){
          if(s<-.00001f||t<-.00001f||s+t>1.00001f)continue;
          const float z=a.z+t*dz1+s*dz2;
          if(z<=depth[p])continue;
          depth[p]=z;
          id[p]=(byte)(o+1);
          int u=(int)(a.u+t*du1+s*du2),v=(int)(a.v+t*dv1+s*dv2);
          const rgba clr=lut[(v<<8)+u];
          // A shallow paint grain and satin-metal variations, defined in screen samples.
          unsigned noise=(unsigned)p*1664525u+(unsigned)y*123487u;
          noise^=noise>>17; noise*=2246822519u;
          int grain=((int)(noise>>28)-7);
          int l=(int)(a.ao+t*da1+s*da2)+(mat==0?grain:grain/2);
          unsigned r=((clr&255)*l)>>8,g=(((clr>>8)&255)*l)>>8,bl=(((clr>>16)&255)*l)>>8;
          if(brightness>1.01f){r+=7;g+=6;bl+=4;}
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
