const MODEL_ID = 'Tamarillo/zeroshot-policy-guard-tiny-en';
const MODEL_REVISION = 'e3c5feb';
const SOUND_LABEL = 'an actionable request to change the sound of a music mix or master';
const OTHER_LABEL = 'a request unrelated to changing a music mix, such as a recipe, coding task, or general question';

let classifierPromise;

function getClassifier(onStatus) {
  if (!classifierPromise) {
    classifierPromise = (async () => {
      onStatus('Preparing the local sound checker…');
      const { env, pipeline } = await import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2');
      env.allowLocalModels = false;
      env.useBrowserCache = true;
      env.backends.onnx.wasm.numThreads = 1;

      return pipeline('zero-shot-classification', MODEL_ID, {
        revision: MODEL_REVISION,
        dtype: 'fp16',
        progress_callback(progress) {
          if (progress.status === 'progress' && Number.isFinite(progress.progress)) {
            onStatus(`Downloading the on-device sound checker · ${Math.round(progress.progress)}%`);
          } else if (progress.status === 'download') {
            onStatus('Downloading the on-device sound checker…');
          }
        },
      });
    })().catch(error => {
      classifierPromise = undefined;
      throw error;
    });
  }
  return classifierPromise;
}

// Text is classified in the browser. It is not sent to an inference API.
window.classifyArtistNote = async (text, onStatus = () => {}) => {
  const classifier = await getClassifier(onStatus);
  onStatus('Checking whether this is a sound adjustment…');
  const result = await classifier(text.slice(0, 1200), [SOUND_LABEL, OTHER_LABEL], {
    hypothesis_template: 'This message is {}.',
    multi_label: false,
  });

  const winner = result.labels[0];
  const confidence = result.scores[0];
  if (winner === SOUND_LABEL && confidence >= 0.62) return 'sound';
  if (winner === OTHER_LABEL && confidence >= 0.62) return 'unrelated';
  return 'unclear';
};
