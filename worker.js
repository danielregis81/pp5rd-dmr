// Web Worker: roda o Pyodide fora da thread principal para a pagina nao travar
// durante o processamento de bases grandes.
importScripts("https://cdn.jsdelivr.net/pyodide/v0.26.2/full/pyodide.js");

let pyodide = null;

async function init() {
  postMessage({ type: "stage", stage: "downloading" });
  pyodide = await loadPyodide();

  postMessage({ type: "stage", stage: "installing" });
  await pyodide.loadPackage("micropip");
  await pyodide.runPythonAsync(`
import micropip
await micropip.install("Unidecode")
`);

  postMessage({ type: "stage", stage: "rules" });
  const [scriptTxt, refTxt] = await Promise.all([
    fetch("formatar_dmr.py?v9").then(r => r.text()),
    fetch("ref/regioes_ref.csv?v9").then(r => r.text()),
  ]);
  pyodide.FS.mkdirTree("/app/ref");
  pyodide.FS.writeFile("/app/formatar_dmr.py", scriptTxt);
  pyodide.FS.writeFile("/app/ref/regioes_ref.csv", refTxt);
  postMessage({ type: "ready" });
}

async function run(file, idioma) {
  const texto = await file.text();
  pyodide.FS.writeFile("/app/entrada.csv", texto);
  postMessage({ type: "stage", stage: "processing" });
  pyodide.globals.set("_idioma_sel", idioma);
  await pyodide.runPythonAsync(`
import os, sys, runpy
os.chdir("/app")
sys.argv = ["formatar_dmr.py", "/app/entrada.csv", "/app/saida.csv", _idioma_sel]
runpy.run_path("/app/formatar_dmr.py", run_name="__main__")
`);
  const saida = pyodide.FS.readFile("/app/saida.csv", { encoding: "utf8" });
  postMessage({ type: "done", saida });
}

self.onmessage = async (ev) => {
  const m = ev.data;
  try {
    if (m.type === "init") await init();
    else if (m.type === "run") await run(m.file, m.idioma);
  } catch (e) {
    postMessage({ type: "error", where: m.type, message: String(e) });
  }
};
