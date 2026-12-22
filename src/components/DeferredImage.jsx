import {useEffect,useRef,useState} from 'react'

// Native lazy loading may fetch several screenfuls on fast connections.
// Share one observer so long rails do not each register scroll handlers.
const pending=new WeakMap()
let observer
export function DeferredImage({eager=false,src,...props}){
  const ref=useRef(null)
  const [visible,setVisible]=useState(eager||typeof IntersectionObserver==='undefined')
  useEffect(()=>{
    if(visible)return
    observer??=new IntersectionObserver(entries=>{
      for(const entry of entries){
        if(entry.isIntersecting)pending.get(entry.target)?.(true)
      }
    },{rootMargin:'300px 180px'})
    const image=ref.current
    pending.set(image,setVisible)
    observer.observe(image)
    return ()=>{observer.unobserve(image);pending.delete(image)}
  },[visible])
  return <img ref={ref} {...props} src={visible?src:undefined} decoding="async" loading={eager?'eager':'lazy'}/>
}
