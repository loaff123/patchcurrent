// Let the platform check syntax. Before using the value, reject silent
// key overwrites, nonfinite values and disguised integer inputs.
export function parse(text){
  const value=JSON.parse(text)
  const stack=[]
  for(const [token] of text.matchAll(/"(?:[^"\\]|\\.)*"(?:\s*:)?|[{}]|[-+0-9eE.]+/g)){
    if(token==='{')stack.push(new Set())
    else if(token==='}')stack.pop()
    else if(token.endsWith(':')){
      const name=JSON.parse(token.slice(0,-1))
      const keys=stack.at(-1)
      if(keys.has(name))throw Error('Duplicate key')
      keys.add(name)
    }else if(/^[-0-9]/.test(token)&&
      (!Number.isFinite(+token)||Number.isInteger(+token)&&(String(+token)!==token||!Number.isSafeInteger(+token))))
      throw Error('Use finite values and plain integers')
  }
  return value
}
