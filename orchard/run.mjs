// CLI bridge. Only stdin, stdout and stderr are connected. No preopened folders.
// This module is built from the local Rust source. Use only this trusted fixture.
import {WASI} from 'node:wasi'
import {readFileSync} from 'node:fs'
const wasi=new WASI({version:'preview1',args:[],env:{},preopens:{},returnOnExit:true})
const bytes=readFileSync(new URL('./qk-orchard.wasm',import.meta.url))
const {instance}=await WebAssembly.instantiate(bytes,wasi.getImportObject())
process.exitCode=wasi.start(instance)
