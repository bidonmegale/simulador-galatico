/* Explicit global time jumps run off the UI thread, including their climate history. */
self.onmessage=event=>{
 try{
  const {state,data,path='lab-action'}=event.data;self.ORBITA_INITIAL=state;
  const simulation=new self.OrbitaLocalSimulation();simulation.load(state);simulation.state.paused=state.paused;
  simulation.onTimeProgress=progress=>self.postMessage({progress});
  const result=simulation.request(path,data);
  self.postMessage({state:result});
 }catch(error){self.postMessage({error:error.message});}
};
