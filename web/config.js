// Optional runtime configuration. Leave apiBase empty when this page is
// served by the bundled Python server (python run.py).
//
// For GitHub Pages + a separately deployed account backend, set:
//   window.VOCAB_APP_CONFIG = { apiBase: "https://your-backend.example.com" };
window.VOCAB_APP_CONFIG = Object.assign({ apiBase: "" }, window.VOCAB_APP_CONFIG || {});
