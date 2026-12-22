import React,{useEffect,useRef} from 'react'

export function Popup({title,close,children}:{title:string;close:()=>void;children:React.ReactNode}) {
  const ref=useRef<HTMLDialogElement>(null)
  useEffect(()=>{
    const dialog=ref.current!
    dialog.showModal()
    return ()=>dialog.close()
  },[])
  return <dialog className="settings registration" ref={ref} aria-label={title} onCancel={close}>
    <div className="settingsTop"><div className="row">
      <h2>{title}</h2>
      <button className="quiet" aria-label="닫기" onClick={close}>×</button>
    </div></div>
    <div className="settingsPanel">{children}</div>
  </dialog>
}
