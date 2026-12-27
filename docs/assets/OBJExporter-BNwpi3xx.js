import{$t as e,Ft as t,_,en as r,g,st as a}from"./OrbitControls-DvveHLhe.js";var o=class{parse(o){let s=``,c=0,l=0,u=0,d=new r,f=new g,p=new r,m=new e,h=[];return o.traverse(function(e){e.isMesh===!0&&function(e){let r=0,g=0,o=0,i=e.geometry,n=new a,v=i.getAttribute(`position`),y=i.getAttribute(`normal`),b=i.getAttribute(`uv`),x=i.getAttribute(`color`),S=i.getIndex();if(s+=`o `+e.name+`
`,e.material&&e.material.name&&(s+=`usemtl `+e.material.name+`
`),v!==void 0)for(let g=0,a=v.count;g<a;g++,r++)d.fromBufferAttribute(v,g),d.applyMatrix4(e.matrixWorld),s+=`v `+d.x+` `+d.y+` `+d.z,x!==void 0&&(f.fromBufferAttribute(x,g),_.workingToColorSpace(f,t),s+=` `+f.r+` `+f.g+` `+f.b),s+=`
`;if(b!==void 0)for(let e=0,t=b.count;e<t;e++,o++)m.fromBufferAttribute(b,e),s+=`vt `+m.x+` `+m.y+`
`;if(y!==void 0){n.getNormalMatrix(e.matrixWorld);for(let e=0,t=y.count;e<t;e++,g++)p.fromBufferAttribute(y,e),p.applyMatrix3(n).normalize(),s+=`vn `+p.x+` `+p.y+` `+p.z+`
`}if(S!==null)for(let e=0,t=S.count;e<t;e+=3){for(let t=0;t<3;t++){let _=S.getX(e+t)+1;h[t]=c+_+(y||b?`/`+(b?l+_:``)+(y?`/`+(u+_):``):``)}s+=`f `+h.join(` `)+`
`}else for(let e=0,t=v.count;e<t;e+=3){for(let t=0;t<3;t++){let _=e+t+1;h[t]=c+_+(y||b?`/`+(b?l+_:``)+(y?`/`+(u+_):``):``)}s+=`f `+h.join(` `)+`
`}c+=r,l+=o,u+=g}(e),e.isLine===!0&&function(e){let t=0,_=e.geometry,r=e.type,g=_.getAttribute(`position`),a=_.getIndex();if(s+=`o `+e.name+`
`,g!==void 0)for(let _=0,r=g.count;_<r;_++,t++)d.fromBufferAttribute(g,_),d.applyMatrix4(e.matrixWorld),s+=`v `+d.x+` `+d.y+` `+d.z+`
`;if(r===`Line`){if(s+=`l `,a!==null)for(let e=0,t=a.count;e<t;e++){let t=a.getX(e)+1;s+=c+t+` `}else for(let e=1,t=g.count;e<=t;e++)s+=c+e+` `;s+=`
`}if(r===`LineSegments`){if(a!==null)for(let e=0,t=a.count-1;e<t;e+=2){let t=a.getX(e)+1,_=a.getX(e+1)+1;s+=`l `+(c+t)+` `+(c+_)+`
`}else for(let e=1,t=e+1,_=g.count;e<_;e+=2,t=e+1)s+=`l `+(c+e)+` `+(c+t)+`
`}c+=t}(e),e.isPoints===!0&&function(e){let r=0,g=e.geometry,a=g.getAttribute(`position`),o=g.getAttribute(`color`);if(s+=`o `+e.name+`
`,a!==void 0){for(let g=0,c=a.count;g<c;g++,r++)d.fromBufferAttribute(a,g),d.applyMatrix4(e.matrixWorld),s+=`v `+d.x+` `+d.y+` `+d.z,o!==void 0&&(f.fromBufferAttribute(o,g),_.workingToColorSpace(f,t),s+=` `+f.r+` `+f.g+` `+f.b),s+=`
`;s+=`p `;for(let e=1,t=a.count;e<=t;e++)s+=c+e+` `;s+=`
`}c+=r}(e)}),s}};export{o as OBJExporter};