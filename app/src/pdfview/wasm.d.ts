// esbuild hands a .wasm import over as its bytes (build.mjs).
declare module '*.wasm' { const bytes: Uint8Array; export default bytes }
