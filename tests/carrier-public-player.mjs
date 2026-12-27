import assert from 'node:assert/strict'
import { carrierPublicPlayer as player } from '../lib/carrier-public-player.ts'
const sample='abcdefghijk'
assert.equal(player('https://www.youtube.com/shorts/'+sample).key, 'youtube:'+sample)
assert.equal(player('https://youtu.be/'+sample+'?x=1').player, 'https://www.youtube.com/embed/'+sample)
assert.equal(player('https://www.tiktok.com/@sample/video/1234567890123456789').player, 'https://www.tiktok.com/player/v1/1234567890123456789?description=1&music_info=1')
for(const url of ['http://youtu.be/'+sample,'https://youtube.com.bad.test/watch?v='+sample,'https://www.youtube.com@evil.test/watch?v='+sample,'https://www.tiktok.com/@bad/video/123?x=1','javascript:alert(1)','https://evil.test/clip.mp4','https://www.youtube.com:8443/watch?v='+sample,'https://www.youtube.com/watch?v=bad','https://www.youtube.com/embed/'+sample+'/extra']) assert.equal(player(url),null)
console.log('Official provider URL validation passed')
