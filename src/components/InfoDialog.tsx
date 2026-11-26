import { useEffect, useRef } from 'react';
import { API_URL } from '../services/analysis';
import { X, AudioLines, FlaskConical, Upload, Headphones, BarChart3 } from 'lucide-react';

export type DialogType = 'guide' | 'research' | null;
export default function InfoDialog({ type, onClose }: { type: DialogType; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const returnFocus = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (type && dialog.current && !dialog.current.open) {
      returnFocus.current = document.activeElement as HTMLElement;
      dialog.current.showModal();
      document.body.style.overflow = 'hidden';
    } else if (!type && dialog.current?.open) dialog.current.close();
    return () => { document.body.style.overflow = ''; };
  }, [type]);
  return <dialog ref={dialog} className="info-dialog" aria-labelledby="info-title" onCancel={onClose} onClose={() => { onClose(); returnFocus.current?.focus(); }} onClick={event => { if (event.target === dialog.current) onClose(); }}>
    <div className="dialog-header"><span className="eyebrow">RESONANCE / {type === 'guide' ? 'QUICK GUIDE' : 'RESEARCH'}</span><button type="button" className="icon-button" aria-label="Close information" onClick={onClose}><X size={20} /></button></div>
    {type === 'guide' ? <div className="dialog-body"><h2 id="info-title">A voice, a few simple steps.</h2><p>Explore the interface with your own recording or a workflow example.</p><ol className="guide-list"><li><Upload /><div><h3>1. Add your audio</h3><p>Upload a readable WAV file or choose Record voice. Microphone access is requested only when you start recording.</p></div></li><li><Headphones /><div><h3>2. Listen before analyzing</h3><p>Preview your audio, replace the file, or record again. For the demo example, no actual recording is played.</p></div></li><li><BarChart3 /><div><h3>3. Explore the scores</h3><p>Select Analyze emotion. {API_URL ? 'Your WAV is sent to the server for analysis. The workflow example remains simulated.' : 'This prototype always returns the same illustrative scores, regardless of the recording.'}</p></div></li></ol><div className="dialog-note"><AudioLines size={20} /><p><strong>{API_URL ? 'Audio is sent only when you analyze.' : 'Your audio stays on this device.'}</strong> {API_URL ? 'The included server processes a temporary WAV and removes it when the request completes.' : 'Uploaded files and microphone recordings are processed locally for playback. Closing or refreshing this page clears the session.'}</p></div></div> : <div className="dialog-body"><h2 id="info-title">An interface for research.</h2><p>Resonance is a frontend prototype for an undergraduate Data Science thesis on speech emotion recognition.</p><div className="research-facts"><div><span>Task</span><strong>Speech emotion classification</strong></div><div><span>Classes</span><strong>Neutral · Happy · Sad · Angry</strong></div><div><span>Current stage</span><strong>{API_URL ? 'Server-connected research interface' : 'Interface prototyping'}</strong></div><div><span>Analysis backend</span><strong>Python + FastAPI</strong></div></div><div className="dialog-note"><FlaskConical size={20} /><p><strong>{API_URL ? 'Results identify whether they are simulated.' : 'All predictions here are simulated.'}</strong> Scores are model outputs, not accuracy, a diagnosis, or a measurement of your feelings.</p></div><h3>How to read the results</h3><p>The highest score determines the displayed class. A score describes a model output; it does not establish a speaker’s internal emotional state. {API_URL ? 'The workflow example always remains simulated.' : 'The same example is returned for every recording in this demo.'}</p></div>}
    <button type="button" className="button primary dialog-done" onClick={onClose}>Got it</button>
  </dialog>;
}
