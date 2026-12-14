import sharp from 'sharp';
import {writeFileSync} from 'node:fs';
const base='media/nakalite-draft/';
const work='output/nakalite-review/';
const stages=["supermarket","night-market","japanese-market","seoul-pop-market"];
for (const lang of ['th','en']) for(const [input,output] of [['how','how-to-play'],['items','item-guide']]){
  await sharp(work+lang+input+'.png').jpeg({quality:94,mozjpeg:true,chromaSubsampling:'4:4:4'}).toFile(base+lang+'/market-dash-'+output+'-'+lang+'.jpg');
}
for(const stage of stages)await sharp(work+stage+'.png').jpeg({quality:93,mozjpeg:true,chromaSubsampling:'4:4:4'}).toFile(base+'gallery/'+stage+'.jpg');
const assets=['market-dash-cover.jpg','market-dash-portrait.jpg', ...stages.map(s=>'gallery/'+s+'.jpg')];
const boxes=[[10,10,1050,350],[1070,10,440,660],[10,370,517,291],[543,370,517,291]];
const labels=['cover','portrait','supermarket','seoul'];
const imgs=await Promise.all([0,1,2,5].map(async (i,j)=>{
  const [left,top,width,height]=boxes[j];
  return {left,top,input:await sharp(base+assets[i]).resize(width,height).png().toBuffer()};
}));
await sharp({create:{width:1520,height:680,channels:3,background:'#0c2928'}}).composite(imgs).jpeg({quality:95,chromaSubsampling:'4:4:4'}).toFile(work+'catalog.jpg');
for(const lang of ['th','en']){
 const guides = ['how-to-play','item-guide'].map(n=>lang+'/market-dash-'+n+'-'+lang+'.jpg');
 const thumb=await Promise.all(guides.map(async(f,i)=>({left:0,top:i*551,input:await sharp(base+f).resize(960,540).png().toBuffer()})));
 await sharp({create:{width:960,height:1091,channels:3,background:'#092520'}}).composite(thumb).jpeg({quality:95,chromaSubsampling:'4:4:4'}).toFile(work+'/guides-'+lang+'.jpg')
}
