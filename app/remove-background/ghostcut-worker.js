// BEN2 by PramaLLC, ONNX export by onnx-community (MIT).
// Keep the revision, byte count, digest and preprocessing settings in sync.
const revision = 'c552aa82688edce09f0ac9d2e31ad53d9d629010';
const url = 'https://huggingface.co/onnx-community/BEN2-ONNX/resolve/' + revision + '/onnx/model_fp16.onnx';
const size = 219121675;
const digest = 'dfdc25f421f32a0d1268e0f2ff2153d340e8f1d52d3dd16f5dc33c1ce85cedf1';
const dist = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.22.0/dist/';
const status = message => self.postMessage({type:'status', message});
let ort, session, gpu = false;

async function verified(bytes) {
  if (bytes.length !== size) return false;
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return Array.from(hash, byte => byte.toString(16).padStart(2,'0')).join('') === digest;
}

async function weights() {
  let cache;
  try {
    cache = await caches.open('ghostcut-ben2-v1');
    const saved = await cache.match(url);
    if (saved) {
      status('Checking saved model…');
      const bytes = new Uint8Array(await saved.arrayBuffer());
      if (await verified(bytes)) return bytes;
      await cache.delete(url);
    }
  } catch { cache = null; } // Private browsing or storage restrictions.
  status('Connecting to Hugging Face…');
  const controller = new AbortController();
  let timer;
  function refreshTimeout() {
    clearTimeout(timer);
    timer = setTimeout(() => controller.abort(), 60000);
  }
  refreshTimeout();
  const bytes = new Uint8Array(size);
  let count = 0, last = -1;
  try {
    const response = await fetch(url, {credentials:'omit', cache:'no-store', signal:controller.signal});
    if (!response.ok || !response.body) throw Error('Download failed (' + response.status + ').');
    const reader = response.body.getReader();
    while (true) {
      const {done,value} = await reader.read();
      if (done) break;
      refreshTimeout();
      if (count + value.length > size) throw Error('Unexpected model size.');
      bytes.set(value,count);
      count += value.length;
      const percent = Math.floor(100 * count / size);
      if (percent !== last) {
        self.postMessage({type:'progress',percent,received:count,total:size});
        last = percent;
      }
    }
  } finally { clearTimeout(timer); }
  status('Verifying BEN2…');
  if (count !== size || !await verified(bytes)) throw Error('Incomplete or invalid model download.');
  if (cache) {
    try { await cache.put(url, new Response(bytes)); }
    catch { /* Continue with the verified in-memory model if storage is full. */ }
  }
  return bytes;
}

async function create(bytes, provider) {
  status(provider === 'webgpu' ? 'Preparing GPU acceleration…' : 'Preparing BEN2 in your browser…');
  return ort.InferenceSession.create(bytes, {
    executionProviders:[provider], enableCpuMemArena:false, enableMemPattern:false
  });
}

async function init() {
  const [runtime,bytes] = await Promise.all([import(dist+'ort.webgpu.bundle.min.mjs'),weights()]);
  ort = runtime;
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.wasmPaths = {wasm:dist+'ort-wasm-simd-threaded.jsep.wasm'};
  if (navigator.gpu) {
    try {
      const adapter = await navigator.gpu.requestAdapter();
      if (adapter?.features.has('shader-f16')) {
        session = await create(bytes,'webgpu');
        gpu = true;
      }
    } catch { /* Unsupported device or graph. Try WASM below. */ }
  }
  if (!session) session = await create(bytes,'wasm');
  self.postMessage({type:'ready'});
}

// Bilinear sampling at pixel centres. No full-size float tensor on large photos.
function resize(sw,sh,dw,dh,source,stride,channels,write) {
  for (let y=0; y<dh; y++) {
    const v = Math.max(0,(y+.5)*sh/dh-.5), y0 = Math.floor(v), fy = v-y0;
    const top = y0*sw, bottom = Math.min(sh-1,y0+1)*sw;
    for (let x=0; x<dw; x++) {
      const u = Math.max(0,(x+.5)*sw/dw-.5), x0 = Math.floor(u), fx = u-x0;
      const x1 = Math.min(sw-1,x0+1);
      for (let c=0; c<channels; c++) {
        const a = source[(top+x0)*stride+c]*(1-fx) + source[(top+x1)*stride+c]*fx;
        const b = source[(bottom+x0)*stride+c]*(1-fx) + source[(bottom+x1)*stride+c]*fx;
        write(y*dw+x,c,a*(1-fy)+b*fy);
      }
    }
  }
}

async function remove({width,height,buffer}) {
  status('Finding the subject…');
  const pixels = new Uint8ClampedArray(buffer);
  const mean = [.485,.456,.406], std = [.229,.224,.225];
  const n = 1024, rgb = new Float32Array(3*n*n);
  resize(width,height,n,n,pixels,4,3,(i,c,v) => { rgb[c*n*n+i] = (v/255-mean[c])/std[c]; });
  const input = new ort.Tensor('float32',rgb,[1,3,n,n]);
  let output;
  try {
    status('Running BEN2 on your image…');
    try { output = await session.run({pixel_values:input}); }
    catch (error) {
      if (!gpu) throw error;
      gpu = false;
      await session.release().catch(()=>{});
      session = await create(await weights(),'wasm');
      output = await session.run({pixel_values:input});
    }
    status('Refining the edges…');
    const mask = output.alphas.data;
    if (mask.length !== n*n || !mask.every(Number.isFinite)) throw Error('Invalid transparency mask.');
    resize(n,n,width,height,mask,1,1,(i,c,v) => {
      pixels[4*i+3] *= Math.max(0,Math.min(1,v));
    });
    self.postMessage({type:'result',width,height,buffer},[buffer]);
  } finally {
    input.dispose();
    if (output) Object.values(output).forEach(t => t.dispose());
  }
}

self.onmessage = async ({data}) => {
  try {
    if (data.type === 'init') await init();
    else if (data.type === 'remove') await remove(data);
  } catch (error) {
    self.postMessage({type:'error',message:error.message || 'Unable to run BEN2.'});
  }
};
