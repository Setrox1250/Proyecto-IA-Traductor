"""Demo académica de Gradio para el pipeline Speech-to-Speech."""

from __future__ import annotations

import html
import os
import tempfile
from pathlib import Path

from src.pipeline.runner import process_audio

TITLE = "Traducción de mensajes de audio con clonación de voz mediante IA"
SUBTITLE = "Sistema Speech-to-Speech español → inglés"

CSS = """
:root {
    --ink: #1b2430; --muted: #5d6b7a; --line: #d9dee5; --bg: #f5f7fa;
    --accent: #1f3a5f; --accent-soft: #e9eef5;
}
body, .gradio-container {background: var(--bg) !important;}
.gradio-container {max-width: 1120px !important; margin: auto; font-family: "Inter", "Segoe UI", system-ui, sans-serif;}
footer {display: none !important;}

#topbar {
    background: var(--accent); color: #fff; padding: 22px 28px; border-radius: 6px 6px 0 0;
}
#topbar .kicker {color: rgba(255,255,255,.7) !important; font-size: .72rem; letter-spacing: .14em; text-transform: uppercase; margin-bottom: 6px;}
#topbar h1 {margin: 0; font-size: 1.45rem; font-weight: 600; line-height: 1.3; color: #fff;}
#topbar .sub {margin-top: 4px; font-size: .92rem; color: rgba(255,255,255,.82) !important;}

#pipeline {
    background: #fff; border: 1px solid var(--line); border-top: none;
    border-radius: 0 0 6px 6px; padding: 14px 28px; display: flex; gap: 0; margin-bottom: 18px;
}
.stage {flex: 1; display: flex; align-items: center; gap: 10px; font-size: .86rem; color: var(--ink);}
.stage .n {
    width: 24px; height: 24px; border-radius: 50%; border: 1px solid var(--accent);
    color: var(--accent); display: inline-flex; align-items: center; justify-content: center;
    font-size: .78rem; font-weight: 600; flex: none;
}
.stage .t small {display: block; color: var(--muted); font-size: .75rem;}
.stage:not(:last-child)::after {content: ""; flex: 1; height: 1px; background: var(--line); margin: 0 14px;}

.sc-card {
    background: #fff !important; border: 1px solid var(--line) !important;
    border-radius: 6px !important; padding: 18px 20px !important; box-shadow: none !important;
}
.sc-card h3, .section-label {
    margin: 0 0 12px; font-size: .74rem !important; letter-spacing: .12em; text-transform: uppercase;
    color: var(--muted) !important; font-weight: 600 !important;
}
.sc-card label > span, .panel .block-label {font-weight: 500 !important; color: var(--ink) !important;}
.sc-card textarea {font-size: .98rem !important; line-height: 1.5;}

#run-btn {
    background: var(--accent) !important; color: #fff !important; border: none !important;
    border-radius: 5px !important; font-weight: 600; min-height: 44px; box-shadow: none !important;
}
#run-btn:hover {background: #17304f !important;}

.metrics {display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; margin-bottom: 14px;}
.metric {border: 1px solid var(--line); border-radius: 5px; padding: 12px 14px; background: #fff;}
.metric .k {font-size: .72rem; text-transform: uppercase; letter-spacing: .08em; color: var(--muted);}
.metric .v {font-size: 1.55rem; font-weight: 600; color: var(--accent); margin-top: 2px;}
.metric .d {font-size: .74rem; color: var(--muted); margin-top: 2px;}
table.stages {width: 100%; border-collapse: collapse; font-size: .88rem; border: none !important;}
.gradio-container .sc-card table.stages, .gradio-container .sc-card table.stages thead, .gradio-container .sc-card table.stages tbody, .gradio-container .sc-card table.stages tr {border: none !important;}
.gradio-container .sc-card table.stages th, .gradio-container .sc-card table.stages td {border: none !important; border-bottom: 1px solid #eef1f4 !important;}
.gradio-container .sc-card table.stages th {border-bottom: 1px solid var(--line) !important;}
table.stages th {text-align: left; font-weight: 600; color: var(--muted); font-size: .72rem;
    text-transform: uppercase; letter-spacing: .08em; padding: 6px 8px; border-bottom: 1px solid var(--line) !important;}
table.stages td {padding: 7px 8px; border-bottom: 1px solid #eef1f4 !important; color: var(--ink);}
table.stages td.r, table.stages th.r {text-align: right; font-variant-numeric: tabular-nums;}
.empty {color: var(--muted); font-size: .9rem; padding: 6px 0;}
#note {color: var(--muted); font-size: .8rem; margin: 12px 2px 0;}
"""

PIPELINE_HTML = """
<div id="topbar">
  <div class="kicker">Proyecto de Inteligencia Artificial</div>
  <h1>{title}</h1>
  <div class="sub">{subtitle}</div>
</div>
<div id="pipeline">
  <div class="stage"><span class="n">1</span><span class="t">Reconocimiento<small>Whisper-small</small></span></div>
  <div class="stage"><span class="n">2</span><span class="t">Traducción<small>MarianMT</small></span></div>
  <div class="stage"><span class="n">3</span><span class="t">Síntesis con voz clonada<small>XTTS-v2</small></span></div>
  <div class="stage"><span class="n">4</span><span class="t">Similitud vocal<small>ECAPA-TDNN</small></span></div>
</div>
""".format(title=html.escape(TITLE), subtitle=html.escape(SUBTITLE))

NOTE = (
    "Procesa mensajes de voz cortos (5 a 15 s); no es traducción simultánea. "
    "La primera ejecución carga los modelos y tarda más que las siguientes. "
    "La similitud ECAPA es la cercanía entre dos embeddings de voz, no un porcentaje de identidad."
)

EMPTY_METRICS = '<div class="empty">Los resultados de tiempo y similitud aparecerán aquí tras procesar un audio.</div>'


def _metrics_html(result: dict) -> str:
    t = result["timings"]
    rows = [
        ("Preprocesamiento de audio", t["preprocessing_sec"]),
        ("Reconocimiento del habla (Whisper)", t["asr_sec"]),
        ("Traducción (MarianMT)", t["translation_sec"]),
        ("Síntesis con voz clonada (XTTS-v2)", t["xtts_sec"]),
        ("Evaluación de similitud (ECAPA)", t["speaker_evaluation_sec"]),
    ]
    body = "".join(
        f'<tr><td>{html.escape(n)}</td><td class="r">{v:.2f} s</td></tr>' for n, v in rows
    )
    rtf = result.get("rtf_total")
    rtf_txt = f"{rtf:.2f}" if isinstance(rtf, (int, float)) else "–"
    return (
        '<div class="metrics">'
        f'<div class="metric"><div class="k">Tiempo total</div><div class="v">{t["total_sec"]:.2f} s</div>'
        '<div class="d">desde el audio hasta la voz generada</div></div>'
        f'<div class="metric"><div class="k">RTF</div><div class="v">{rtf_txt}</div>'
        '<div class="d">tiempo de proceso / duración del audio</div></div>'
        f'<div class="metric"><div class="k">Similitud ECAPA</div><div class="v">{result["speaker_similarity"]:.4f}</div>'
        '<div class="d">coseno entre voz original y generada</div></div>'
        "</div>"
        '<table class="stages"><thead><tr><th>Etapa</th><th class="r">Duración</th></tr></thead>'
        f"<tbody>{body}</tbody></table>"
    )


def _run_demo(audio_path: str):
    if not audio_path:
        raise ValueError("Carga o graba un audio antes de ejecutar el pipeline.")
    with tempfile.TemporaryDirectory(prefix="s2s_demo_") as tmp_dir:
        result = process_audio(audio_path, tmp_dir)
        # process_audio guarda output.wav en el directorio temporal; se copia a
        # un archivo persistente antes de que TemporaryDirectory lo elimine.
        output = Path(tmp_dir) / "output.wav"
        if not output.exists():
            raise FileNotFoundError(f"No se generó el audio esperado: {output}")
        file_descriptor, persisted_name = tempfile.mkstemp(
            suffix=".wav", prefix="s2s_output_"
        )
        os.close(file_descriptor)
        persisted = Path(persisted_name)
        persisted.write_bytes(output.read_bytes())
    return (
        result["transcription_es"],
        result["translation_en"],
        str(persisted),
        _metrics_html(result),
    )


def create_demo():
    """Construye, sin lanzar, la interfaz Gradio para facilitar pruebas."""
    import gradio as gr

    theme = gr.themes.Base(
        primary_hue=gr.themes.colors.slate,
        neutral_hue=gr.themes.colors.slate,
        radius_size=gr.themes.sizes.radius_sm,
        font=[gr.themes.Font("Segoe UI"), gr.themes.Font("system-ui"), gr.themes.Font("sans-serif")],
    ).set(
        body_background_fill="#f5f7fa",
        block_background_fill="#ffffff",
        block_border_width="0px",
        block_shadow="none",
    )

    force_light = "() => { document.body.classList.remove('dark'); }"

    with gr.Blocks(
        title="Traductor Speech-to-Speech con clonación de voz",
        theme=theme,
        css=CSS,
        js=force_light,
    ) as demo:
        gr.HTML(PIPELINE_HTML)
        with gr.Row(equal_height=False):
            with gr.Column(scale=5, elem_classes="sc-card"):
                gr.HTML('<div class="section-label">Entrada</div>')
                audio_input = gr.Audio(
                    sources=["upload", "microphone"],
                    type="filepath",
                    label="Mensaje de voz en español",
                )
                run = gr.Button("Procesar audio", elem_id="run-btn")
            with gr.Column(scale=6, elem_classes="sc-card"):
                gr.HTML('<div class="section-label">Resultado</div>')
                transcription = gr.Textbox(
                    label="Transcripción (español)", lines=2, interactive=False
                )
                translation = gr.Textbox(
                    label="Traducción (inglés)", lines=2, interactive=False
                )
                audio_output = gr.Audio(label="Audio generado en inglés")
        with gr.Column(elem_classes="sc-card"):
            gr.HTML('<div class="section-label">Métricas de ejecución</div>')
            metrics = gr.HTML(EMPTY_METRICS)
        gr.HTML(f'<div id="note">{html.escape(NOTE)}</div>')
        run.click(
            _run_demo,
            inputs=audio_input,
            outputs=[transcription, translation, audio_output, metrics],
        )
    return demo


if __name__ == "__main__":
    create_demo().launch()
