export function loop(issue:string,clients:{call:(name:string,p:Record<string,unknown>)=>Promise<unknown>}[]):Promise<{json:{trust:string}}|undefined>
