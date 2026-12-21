import { expect, test } from '@jest/globals';
import { encodeBillboardPixels } from '../../shared/billboardPixels.js';
import { topLineSchema } from '../../backend/src/validators/cms.validator.js';
import { DEFAULT_TOP_LINE, TOP_LINE_MOTION_PRESETS } from '../../shared/topLine.js';

test('images become compact indexed dots with transparency instead of an uploaded asset', () => {
 const graphic = encodeBillboardPixels(new Uint8ClampedArray([255,0,0,255, 255,0,0,255, 0,0,0,0, 0,255,0,255]),4,1);
 expect(graphic).toEqual({width:4,height:1,palette:['#ff0000','#00ff00'],pixels:'0000ff01'});
 expect(topLineSchema.body.parse({...DEFAULT_TOP_LINE,enabled:true,text:'',graphic})).toMatchObject({graphic});
});
test('quantization bounds the palette to 64 colors', () => {
 const rgba=[];for(let r=0;r<256;r+=17)for(let g=0;g<256;g+=17)for(let b=0;b<256;b+=17)rgba.push(r,g,b,255);
 const result=encodeBillboardPixels(rgba,96,32);
 expect(result.palette.length).toBeLessThanOrEqual(64);expect(result.pixels).toHaveLength(6144);
});
test('pixel payload validation rejects malformed or unbounded artwork and keeps enabled content required', () => {
 const graphic={width:2,height:1,palette:['#ff0000'],pixels:'00ff'};
 const invalid=[{...graphic,width:97},{...graphic,height:33},{...graphic,width:1.5},{...graphic,pixels:'00'},
 {...graphic,pixels:'0001'},{...graphic,palette:['red']},{...graphic,url:'https://example.test/image.png'},
 {...graphic,palette:Array(65).fill('#000000')},{...graphic,pixels:'<img>'}];
 for(const value of invalid)expect(topLineSchema.body.safeParse({...DEFAULT_TOP_LINE,enabled:true,graphic:value}).success).toBe(false);
 expect(topLineSchema.body.safeParse({...DEFAULT_TOP_LINE,enabled:true}).success).toBe(false);
 for(const preset of TOP_LINE_MOTION_PRESETS)expect(topLineSchema.body.parse({...DEFAULT_TOP_LINE,enabled:true,text:'Hello 🎉',motionPreset:preset.value}).motionPreset).toBe(preset.value);
});
