# Builds the AI library for site/ from the public packages (it is not kept in this repo)
set -e; [ -d site ] || exit 0
npm install --no-save --no-audit --no-fund @huggingface/transformers@4.3.2 onnxruntime-web@1.31.0-dev.20260914-8d85527a0 esbuild@0.28.2
npx esbuild ai-entry.mjs --bundle --minify --format=esm --platform=browser --alias:onnxruntime-web/webgpu=onnxruntime-web/wasm '--external:node:*' --legal-comments=inline --outfile=site/try/video/vendor/ai.js
# The same library for the graphics card (needs a browser with JSPI)
[ -d site/transcribe/vendor ] && npx esbuild gpu-entry.mjs --bundle --minify --format=esm --platform=browser --alias:onnxruntime-web/webgpu=onnxruntime-web/jspi '--external:node:*' --legal-comments=inline --outfile=site/transcribe/vendor/ai-gpu.js
