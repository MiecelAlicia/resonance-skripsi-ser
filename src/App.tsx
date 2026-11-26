import { useEffect, useRef, useState } from 'react';
import { AlertCircle, ArrowRight, ArrowUpRight, AudioLines, BarChart3, Check, ChevronDown, CircleHelp, FileAudio, FlaskConical, Headphones, Info, LoaderCircle, Mic, RotateCcw, ShieldCheck, SlidersHorizontal, Sparkles, Square, Upload, X } from 'lucide-react';
import { Button } from './components/ui/button';
import AudioPlayer from './components/AudioPlayer';
import InfoDialog, { type DialogType } from './components/InfoDialog';
import Waveform from './components/Waveform';
import { useRecorder } from './hooks/useRecorder';
import { formatBytes, formatTime, prepareAudio } from './lib/audio';
import { API_URL, SHOW_PROTOTYPE_CONTROLS, analyzeAudio, createDemoSource } from './services/analysis';
import { EMOTIONS, type AnalysisResult, type AudioSource, type Phase } from './types';

const descriptions = {
  Neutral: 'A relatively neutral vocal expression.',
  Happy: 'A vocal expression associated with happiness.',
  Sad: 'A vocal expression associated with sadness.',
  Angry: 'A vocal expression associated with anger.',
};

export default function App() {
  const [tab, setTab] = useState<'upload' | 'record'>('upload');
  const [source, setSource] = useState<AudioSource | null>(null);
  const [phase, setPhase] = useState<Phase>('empty');
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [fieldError, setFieldError] = useState('');
  const [analysisError, setAnalysisError] = useState('');
  const [isReading, setIsReading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [dialog, setDialog] = useState<DialogType>(null);
  const [failNext, setFailNext] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const requestId = useRef(0);
  const controller = useRef<AbortController | null>(null);
  const recordTab = useRef<HTMLButtonElement>(null);
  const uploadTab = useRef<HTMLButtonElement>(null);

  function acceptSource(next: AudioSource) {
    requestId.current += 1;
    controller.current?.abort();
    setSource(next);
    setResult(null);
    setAnalysisError('');
    setFieldError('');
    setIsReading(false);
    setPhase('ready');
  }
  const recorder = useRecorder(acceptSource);
  const recordingBusy = recorder.status !== 'idle';
  const busy = phase === 'processing' || isReading || recordingBusy;

  useEffect(() => () => { if (source?.url) URL.revokeObjectURL(source.url); }, [source]);
  useEffect(() => () => { controller.current?.abort(); requestId.current += 1; }, []);

  function clearAudio() {
    requestId.current += 1;
    controller.current?.abort();
    recorder.cancel();
    recorder.clearError();
    setSource(null);
    setPhase('empty');
    setResult(null);
    setFieldError('');
    setAnalysisError('');
    setIsReading(false);
    if (fileInput.current) fileInput.current.value = '';
  }
  function useDemo() {
    recorder.cancel();
    recorder.clearError();
    acceptSource(createDemoSource());
  }
  async function loadFile(file: File) {
    recorder.cancel();
    recorder.clearError();
    controller.current?.abort();
    const id = ++requestId.current;
    setFieldError(''); setAnalysisError(''); setResult(null);
    setPhase(source ? 'ready' : 'empty');
    setIsReading(true);
    try {
      const next = await prepareAudio(file, file.name, 'upload');
      if (id !== requestId.current) { if (next.url) URL.revokeObjectURL(next.url); return; }
      acceptSource(next);
    } catch (caught) {
      if (id === requestId.current) setFieldError(caught instanceof Error ? caught.message : 'This recording could not be opened. Try another WAV file.');
    } finally { if (id === requestId.current) setIsReading(false); }
  }
  async function runAnalysis(overrideAudio?: AudioSource, forceError = failNext) {
    const audio = overrideAudio ?? source;
    if (!audio) return;
    controller.current?.abort();
    const currentController = new AbortController();
    controller.current = currentController;
    setPhase('processing'); setResult(null); setAnalysisError(''); setFailNext(false);
    try {
      const next = await analyzeAudio(audio, { signal: currentController.signal, forceError });
      if (!currentController.signal.aborted) { setResult(next); setPhase('success'); }
    } catch (caught) {
      if (currentController.signal.aborted) return;
      setAnalysisError(caught instanceof Error ? caught.message : 'The analysis could not be completed. Try again.');
      setPhase('error');
    }
  }
  function cancelAnalysis() { controller.current?.abort(); setPhase(source ? 'ready' : 'empty'); }
  function switchTab(next: 'upload' | 'record', focus = false) {
    if (recordingBusy) recorder.cancel();
    recorder.clearError(); setFieldError(''); setTab(next);
    if (focus) (next === 'upload' ? uploadTab : recordTab).current?.focus();
  }
  function previewState(next: Phase) {
    if (next === 'empty') { clearAudio(); return; }
    const audio = createDemoSource();
    useDemo();
    if (next === 'processing') { void runAnalysis(audio, false); return; }
    if (next === 'success') {
      const currentId = requestId.current;
      void analyzeAudio(audio, { delayMs: 0 }).then(value => { if (requestId.current === currentId) { setResult(value); setPhase('success'); } });
    }
    if (next === 'error') { setPhase('error'); setAnalysisError('This is a simulated processing failure. Your audio is still available. Try the analysis again.'); }
  }
  const simulated = result?.simulated ?? (!API_URL || source?.kind === 'demo');
  const step = phase === 'success' || phase === 'error' ? 2 : phase === 'processing' ? 1 : 0;
  const statusMessage = isReading ? 'Reading your audio locally.' : recordingBusy ? '' : phase === 'empty' ? 'Ready for an audio recording.' : phase === 'ready' ? 'Audio ready. You can analyze it now.' : phase === 'processing' ? (simulated ? 'Running simulated analysis.' : 'Analyzing audio on the research server.') : phase === 'success' ? result ? `${result.simulated ? 'Simulated result' : 'Model result'} ready. ${result.label} has the highest score at ${Math.round(result.scores[result.label] * 100)} percent.` : 'Result ready.' : 'Analysis failed. Your audio is still available.';

  return <>
    <a className="skip-link" href="#workspace">Skip to analysis workspace</a>
    <header className="site-header"><div className="header-inner">
      <a href="#workspace" className="brand" aria-label="Resonance analysis workspace"><span className="brand-mark"><AudioLines size={23} strokeWidth={1.8} /></span><span>resonance<span className="brand-dot">.</span></span></a>
      <nav aria-label="Main navigation"><a href="#workspace" className="nav-active" aria-current="page">Workspace</a><Button variant="raw" type="button" onClick={() => setDialog('guide')}>Quick guide</Button><Button variant="raw" type="button" onClick={() => setDialog('research')}>The research <ArrowUpRight size={13} /></Button></nav>
      <span className="header-badge"><span className="status-dot" />Research prototype</span>
    </div></header>

    <main className="main-shell" id="workspace">
      <div className="intro-row"><div className="intro-copy"><p className="eyebrow"><span />SPEECH EMOTION RECOGNITION</p><h1>Explore emotion <em>in speech.</em></h1><p className="intro-description">A voice carries more than words. Upload or record audio to explore four emotion classes.</p></div><Button variant="secondary" className="intro-demo" type="button" onClick={useDemo} disabled={busy}><Sparkles size={16} />Try a demo<ArrowUpRight size={15} /></Button></div>

      <div className="demo-notice"><span className="notice-icon"><FlaskConical size={17} /></span><p>{API_URL ? <><strong>Research analysis.</strong> Audio is sent to the configured server when you analyze. Demo examples remain simulated.</> : <><strong>A preview of what’s coming.</strong> The research model is being fine-tuned. All analysis results here are simulated.</>}</p><Button variant="raw" type="button" onClick={() => setDialog('research')} aria-label="Learn about the research prototype"><Info size={17} /></Button></div>

      <ol className="journey" aria-label="Analysis workflow">
        {['Add your audio', 'Run the analysis', 'Explore the results'].map((label, i) => <li key={label} className={i <= step ? 'journey-active' : ''} aria-current={i === step ? 'step' : undefined}><span className="step-number">{i < step ? <Check size={13} /> : `0${i + 1}`}</span><span>{label}</span>{i < 2 && <span className="journey-line" aria-hidden="true" />}</li>)}
      </ol>

      <div className="workspace-grid">
        <section className="workspace-card input-card" aria-labelledby="input-title">
          <div className="card-heading"><div><span className="section-kicker">INPUT</span><h2 id="input-title">Your audio</h2></div><span className="step-label">Step 01</span></div>
          <div className="source-tabs" role="tablist" aria-label="Audio source">
            <Button variant="raw" ref={uploadTab} role="tab" id="upload-tab" aria-controls="upload-panel" aria-selected={tab === 'upload'} tabIndex={tab === 'upload' ? 0 : -1} type="button" onClick={() => switchTab('upload')} onKeyDown={event => { if (['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(event.key)) { event.preventDefault(); switchTab(event.key === 'Home' ? 'upload' : 'record', true); } }}><Upload size={16} />Upload audio</Button>
            <Button variant="raw" ref={recordTab} role="tab" id="record-tab" aria-controls="record-panel" aria-selected={tab === 'record'} tabIndex={tab === 'record' ? 0 : -1} type="button" onClick={() => switchTab('record')} onKeyDown={event => { if (['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(event.key)) { event.preventDefault(); switchTab(event.key === 'End' ? 'record' : 'upload', true); } }}><Mic size={16} />Record voice</Button>
          </div>
          <input id="audio-file" ref={fileInput} type="file" className="visually-hidden" tabIndex={-1} aria-label="Choose a WAV audio file" accept=".wav,audio/wav,audio/x-wav" onChange={event => { const file = event.target.files?.[0]; if (file) void loadFile(file); event.target.value = ''; }} />
          <div id="upload-panel" role="tabpanel" aria-labelledby="upload-tab" hidden={tab !== 'upload'}>
            {!source && <div className={`upload-zone ${dragging ? 'dragging' : ''}`} onDragOver={event => { event.preventDefault(); setDragging(true); }} onDragLeave={() => setDragging(false)} onDrop={event => { event.preventDefault(); setDragging(false); const file = event.dataTransfer.files[0]; if (file) void loadFile(file); }}>
              <div className="upload-symbol"><Upload size={26} strokeWidth={1.6} /></div><h3>{isReading ? 'Reading your recording…' : 'Drop your recording here'}</h3><p>Choose a WAV file from your device</p><Button variant="outline" type="button" onClick={() => fileInput.current?.click()} disabled={isReading}><FileAudio size={15} />Choose audio file</Button><span className="zone-note">{'WAV format · converted locally to PCM'}</span>
            </div>}
            {source && <div className="replace-hint"><span><Upload size={15} />Use another recording?</span><Button variant="raw" type="button" className="text-button" disabled={busy} onClick={() => fileInput.current?.click()}>Choose a file<ArrowUpRight size={13} /></Button></div>}
          </div>
          <div id="record-panel" role="tabpanel" aria-labelledby="record-tab" hidden={tab !== 'record'}>
            <div className={`record-zone ${recorder.status === 'recording' ? 'is-recording' : ''}`}>
              <span className="record-symbol"><Mic size={26} strokeWidth={1.6} /></span>
              <h3>{recorder.status === 'recording' ? 'Listening to your voice' : recorder.status === 'requesting' ? 'Waiting for microphone access' : recorder.status === 'preparing' ? 'Preparing your recording…' : 'A moment. A voice. An emotion.'}</h3>
              <p>{recorder.status === 'recording' ? 'Speak naturally. Stop when you’re ready.' : 'Record a short clip using your microphone.'}</p>
              {recorder.status === 'recording' ? <><span className="record-time" role="timer" aria-label={`Recording time ${formatTime(recorder.seconds)}`}><span className="record-dot" />{formatTime(recorder.seconds)}</span><Button variant="raw" type="button" className="button recording-button" onClick={recorder.stop}><Square size={13} fill="currentColor" />Stop recording</Button><Button variant="raw" type="button" className="text-button" onClick={recorder.cancel}>Discard recording</Button></> : <><Button variant="outline" type="button" disabled={recorder.status !== 'idle' || phase === 'processing' || isReading} onClick={() => { controller.current?.abort(); setResult(null); setPhase(source ? 'ready' : 'empty'); void recorder.start(); }}>{recorder.status === 'idle' ? <Mic size={15} /> : <LoaderCircle size={15} className="spin" />}{recorder.status === 'requesting' ? 'Requesting access…' : recorder.status === 'preparing' ? 'Preparing…' : 'Start recording'}</Button>{recorder.status === 'requesting' && <Button variant="raw" type="button" className="text-button" onClick={recorder.cancel}>Cancel request</Button>}<span className="zone-note">Microphone permission is requested when you start. Recordings are converted to WAV.</span></>}
            </div>
          </div>

          {source && !recordingBusy && <div className={`selected-audio ${source.kind === 'demo' ? 'selected-demo' : ''}`}>
            <div className="selected-file-heading"><span className="file-symbol">{source.kind === 'demo' ? <Sparkles size={20} /> : <FileAudio size={20} />}</span><div className="file-details"><h3>{source.name}</h3><p>{source.kind === 'demo' ? 'Interface walkthrough · no audio file' : `${source.kind === 'recording' ? 'Microphone recording' : 'Local audio file'}${source.blob ? ` · ${formatBytes(source.blob.size)}` : ''}`}</p></div><Button variant="raw" type="button" className="icon-button remove-audio" aria-label="Remove selected audio" disabled={busy} onClick={clearAudio}><X size={17} /></Button></div>
            {source.kind === 'demo' ? <><Waveform peaks={[]} illustrative /><div className="demo-example-note"><Info size={14} /><p>Illustrative waveform. This example demonstrates the flow without playing a recording.</p></div></> : <AudioPlayer source={source} />}
            <div className="audio-ready"><span><Check size={13} />Ready to analyze</span>{source.duration !== null && <span>{formatTime(source.duration)} duration</span>}</div>
          </div>}

          {(fieldError || recorder.error) && <div className="inline-error" role="alert"><AlertCircle size={17} /><p>{fieldError || recorder.error}</p></div>}
          {!source && !recordingBusy && <div className="example-strip"><span>Just exploring?</span><Button variant="raw" className="text-button" type="button" onClick={useDemo} disabled={isReading}>Use an example<ArrowRight size={14} /></Button></div>}
          <div className="input-card-bottom"><Button variant="default" type="button" className="analyze-button" disabled={!source || busy} onClick={() => void runAnalysis()}>{phase === 'processing' ? <LoaderCircle size={17} className="spin" /> : <AudioLines size={17} />}{phase === 'processing' ? 'Analyzing audio…' : phase === 'error' ? 'Try analysis again' : 'Analyze emotion'}<ArrowRight size={17} className="button-end" /></Button><p className="local-note"><ShieldCheck size={13} />{API_URL ? 'Audio is sent to the research server when you analyze.' : 'Your audio stays in your browser.'}</p></div>
        </section>

        <section className={`workspace-card results-card state-${phase}`} aria-labelledby="results-title" aria-busy={phase === 'processing'}>
          <div className="card-heading"><div><span className="section-kicker">OUTPUT</span><h2 id="results-title">Emotion insights</h2></div><span className="simulation-badge"><FlaskConical size={12} />{simulated ? 'Simulated' : 'Server analysis'}</span></div>
          {(phase === 'empty' || phase === 'ready') && <div className="empty-results"><div className="empty-chart" aria-hidden="true"><span /><span /><span /><span /><span /></div><h3>A little insight starts here.</h3><p>{phase === 'ready' ? 'Your audio is ready. Run the analysis to explore the four emotion scores.' : 'Add a recording, then run the analysis. Your emotion scores will appear here.'}</p><div className="empty-emotions">{EMOTIONS.map(emotion => <span key={emotion}>{emotion}</span>)}</div></div>}
          {phase === 'processing' && <div className="processing-results" role="status"><div className="processing-orbit"><AudioLines size={30} /><span /></div><h3>Finding the signal.</h3><p>{simulated ? 'Running the simulated analysis.' : 'Running server analysis.'}<br />Your results will be ready in a moment.</p><Button variant="raw" type="button" className="text-button" onClick={cancelAnalysis}>Cancel analysis</Button></div>}
          {phase === 'error' && <div className="error-results"><span className="error-symbol"><AlertCircle size={29} /></span><h3>Let’s give that another try.</h3><p role="alert">{analysisError}</p><Button variant="outline" type="button" onClick={() => void runAnalysis(undefined, false)}><RotateCcw size={15} />Retry analysis</Button><Button variant="raw" type="button" className="text-button" onClick={clearAudio}>Choose different audio</Button></div>}
          {phase === 'success' && result && <div className="results-content"><div className="prediction-summary"><div><span className="prediction-eyebrow">PREDICTED EMOTION</span><div className="prediction-label">{result.label}<span className="emotion-face" aria-hidden="true">{{ Neutral: '–', Happy: '☺', Sad: '☹', Angry: '!' }[result.label]}</span></div></div><div className="top-score"><strong>{Math.round(result.scores[result.label] * 100)}<span>%</span></strong><span>{result.simulated ? 'illustrative score' : 'model score'}</span></div></div><p className="prediction-description">{descriptions[result.label]}</p><div className="score-heading"><h3>Emotion scores</h3><span>0–100%</span></div><div className="emotion-bars" role="img" aria-label={`${result.simulated ? "Simulated" : "Model"} scores: ${EMOTIONS.map(e => `${e} ${Math.round(result.scores[e] * 100)} percent`).join(", ")}. These are model outputs, not accuracy.`}>{EMOTIONS.map(emotion => <div className={`emotion-row ${emotion === result.label ? 'highest' : ''}`} key={emotion}><div className="emotion-row-heading"><span>{emotion}{emotion === result.label && <span className="highest-label">Highest</span>}</span><span>{Math.round(result.scores[emotion] * 100)}%</span></div><div className="score-track"><div style={{ width: `${result.scores[emotion] * 100}%` }} /></div></div>)}</div><div className="result-explanation"><Info size={15} /><p>Scores represent model outputs, not certainty about the speaker’s emotional state.</p></div><Button variant="raw" type="button" className="text-button another-analysis" onClick={clearAudio}>Analyze another recording<ArrowUpRight size={14} /></Button></div>}
          <div className="result-bottom"><span className="status-dot" /><span>{phase === 'success' ? `${result?.simulated ? 'Example' : 'Analysis'} complete · ${result?.model_version ?? ''}` : phase === 'processing' ? 'Analysis in progress' : phase === 'error' ? 'Recording retained · ready to retry' : 'Four classes. One clear overview.'}</span><BarChart3 size={14} /></div>
        </section>
      </div>
      <p className="visually-hidden" aria-live="polite" aria-atomic="true">{statusMessage}</p>

      <section className="good-to-know" aria-labelledby="know-title"><div className="knowledge-heading"><h2 id="know-title">A few things to know</h2><Button variant="raw" type="button" className="text-button" onClick={() => setDialog('guide')}>Read the quick guide<ArrowUpRight size={14} /></Button></div><div className="knowledge-grid"><article><span className="knowledge-icon"><Headphones size={19} strokeWidth={1.7} /></span><div><h3>Start with a clear recording</h3><p>A short clip with one speaker makes a useful starting point for analysis.</p></div></article><article><span className="knowledge-icon"><ShieldCheck size={19} strokeWidth={1.7} /></span><div><h3>Local audio. Your control.</h3><p>{API_URL ? 'Recordings stay local until you choose to analyze them on the server.' : 'This demo keeps recordings on your device. Replace or remove your audio at any time.'}</p></div></article><article><span className="knowledge-icon"><FlaskConical size={19} strokeWidth={1.7} /></span><div><h3>Built for a research question</h3><p>Explore four speech emotion classes in a research interface.</p></div></article></div></section>

      {SHOW_PROTOTYPE_CONTROLS && <details className="demo-controls"><summary><SlidersHorizontal size={14} /><span>Prototype controls</span><span className="controls-caption">Explore interface states</span><ChevronDown size={14} /></summary><div className="demo-controls-body"><p>These controls are for reviewing the prototype. They use the workflow example and do not analyze a real recording.</p><div className="controls-row"><label>Preview a state<select value={phase} onChange={event => previewState(event.target.value as Phase)}><option value="empty">No audio selected</option><option value="ready">Audio ready</option><option value="processing">Processing → success</option><option value="success">Successful analysis</option><option value="error">Failed analysis</option></select></label><label className="checkbox-label"><input type="checkbox" checked={failNext} onChange={event => setFailNext(event.target.checked)} /><span>Simulate a failure on the next analysis</span></label></div></div></details>}
    </main>
    <footer className="site-footer"><span><AudioLines size={16} />Resonance<span className="footer-divider" />A speech emotion research prototype</span><Button variant="raw" type="button" onClick={() => setDialog('research')}><CircleHelp size={14} />About this prototype</Button></footer>
    <InfoDialog type={dialog} onClose={() => setDialog(null)} />
  </>;
}
