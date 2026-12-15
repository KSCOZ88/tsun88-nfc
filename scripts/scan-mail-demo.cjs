const {makeMessage}=require('../server/scan-card');
const {thumbnail}=require('../server/scan-images');
(async()=>{
const point={latitude:22.282,longitude:114.161,accuracy:35,zone:'Asia/Hong_Kong'};
const tile=await thumbnail(point).catch(()=>null);
console.error('NFC email thumbnail:',!!tile);
const emails=['en','zh-Hant'].map(lang=>['open','location'].map((kind,i)=>{
 const timestamp=Date.parse('2026-12-15T06:31:00Z')+60000*i;
 return makeMessage({pet:'Lucky',lang,portrait:{preview:'__PET_FACE__'},thumbnail:tile?{preview:'data:image/png;base64,'+tile.content}:null},{...point,kind,timestamp},timestamp);
}));
process.stdout.write(JSON.stringify(emails));
})();