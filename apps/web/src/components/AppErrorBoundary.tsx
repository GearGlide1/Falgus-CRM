import { Component, type ReactNode } from 'react';

export class AppErrorBoundary extends Component<{children:ReactNode},{failed:boolean}> {
  state={failed:false};
  static getDerivedStateFromError(){return {failed:true};}
  render(){
    if(this.state.failed)return <main style={{padding:24,maxWidth:520,margin:'10vh auto'}} role="alert">
      <h1>The app could not load</h1><p>ऐप लोड नहीं हो सका। Please reload to try again. Saved records are kept.</p>
      <button type="button" onClick={()=>location.reload()}>Reload / फिर लोड करें</button>
    </main>;
    return this.props.children;
  }
}
