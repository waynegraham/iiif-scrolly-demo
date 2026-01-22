import "./style.css";

import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

import maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { WarpedMapLayer } from "@allmaps/maplibre";

gsap.registerPlugin(ScrollTrigger);

/**
 * Your sources:
 * - Allmaps manifest (map)
 * - Gallica Jikji manifest (image, multi-canvas)
 * - IIIF Cookbook audio (Sound + accompanyingCanvas)
 * - IIIF Cookbook video (Video)
 */
const SOURCES = [
  {
    id: "map",
    title: "Georeferenced Map (Allmaps)",
    body:
      "Interactive map stage using MapLibre + Allmaps warped layer. This is where people go 'oooh' and then scroll away.",
    kind: "map",
    manifestUrl: "https://annotations.allmaps.org/manifests/631b96e4d6d3f421",
  },
  {
    id: "jikji",
    title: "Korean Jikji (Gallica, paged)",
    body:
      "A classic multi-canvas book manifest. We display a canvas image and can advance pages by scroll progress if you want.",
    kind: "iiif-image-paged",
    manifestUrl: "https://gallica.bnf.fr/iiif/ark:/12148/btv1b52513236c/manifest.json",
    pageIndex: 0,
  },
  {
    id: "audio",
    title: "Audio with Accompanying Canvas",
    body:
      "IIIF Sound painting annotation, plus an accompanying canvas image (score).",
    kind: "iiif-audio",
    manifestUrl:
      "https://iiif.io/api/cookbook/recipe/0014-accompanyingcanvas/manifest.json",
  },
  {
    id: "video",
    title: "IIIF Video Canvas",
    body:
      "Video painting annotation. We can autoplay muted, or scrub time using scroll progress.",
    kind: "iiif-video",
    manifestUrl: "https://iiif.io/api/cookbook/recipe/0003-mvm-video/manifest.json",
  },
];

// If Gallica or other sources block CORS, run the dev proxy below and swap to:
// const PROXY = "http://localhost:8787/?url=";
const PROXY = "";

const stepsEl = document.getElementById("steps");
const hudTitle = document.getElementById("hudTitle");
const hudMeta = document.getElementById("hudMeta");

const panes = {
  map: document.getElementById("mapStage"),
  img: document.getElementById("imgStage"),
  video: document.getElementById("videoStage"),
  audioPane: document.getElementById("audioPane"),
  audioBackdrop: document.getElementById("audioBackdrop"),
  audio: document.getElementById("audioStage"),
};

function setActivePane(which) {
  // Hide all
  [panes.map, panes.img, panes.video, panes.audioPane].forEach((el) =>
    el.classList.remove("active")
  );

  // Stop media to avoid chaos
  try { panes.video.pause(); } catch {}
  try { panes.audio.pause(); } catch {}

  if (which === "map") panes.map.classList.add("active");
  if (which === "img") panes.img.classList.add("active");
  if (which === "video") panes.video.classList.add("active");
  if (which === "audio") panes.audioPane.classList.add("active");
}

function iiifLabel(labelObj) {
  if (!labelObj) return "";
  const v = labelObj.en || Object.values(labelObj)[0];
  return Array.isArray(v) ? v[0] : v;
}

// Presentation 3: canvas.items[0] => AnnotationPage => items => painting anno => body
function findPaintingBody(canvas) {
  const page = canvas?.items?.[0];
  const anno = page?.items?.find((a) => a.motivation === "painting");
  return anno?.body || null;
}

async function fetchJson(url) {
  const target = PROXY ? `${PROXY}${encodeURIComponent(url)}` : url;
  const res = await fetch(target);
  if (!res.ok) throw new Error(`Fetch failed ${res.status}: ${url}`);
  return res.json();
}

/** ---------- Renderers ---------- **/

let map;
let warpedLayer;

async function renderMap(source) {
  setActivePane("map");
  hudTitle.textContent = source.title;
  hudMeta.textContent = "MapLibre + Allmaps warped layer";

  if (!map) {
    map = new maplibregl.Map({
      container: panes.map,
      style: "https://basemaps.cartocdn.com/gl/voyager-gl-style/style.json",
      center: [0, 20],
      zoom: 1.5,
      maxPitch: 0,
    });

    warpedLayer = new WarpedMapLayer();
    map.on("load", () => {
      map.addLayer(warpedLayer);
    });
  }

  // Wait for map style load if needed
  await new Promise((resolve) => {
    if (map.loaded()) return resolve();
    map.once("load", resolve);
  });

  // Allmaps plugin can load by URL. If the URL is a manifest that includes georeference annotations,
  // the layer can resolve them (depending on the resource).
  // If your Allmaps resource is a georeference annotation URL instead of a manifest,
  // you can swap manifestUrl for that annotation URL.
  warpedLayer.removeAll?.(); // newer versions
  try {
    await warpedLayer.addGeoreferenceAnnotationByUrl(source.manifestUrl);
  } catch (e) {
    // Some Allmaps resources are manifests that need a slightly different entrypoint.
    // If this throws, use an annotation URL instead (common in Allmaps docs).
    console.warn("Allmaps load failed. Try using a georeference annotation URL.", e);
    hudMeta.textContent = "Allmaps load failed here. Use a georeference annotation URL or proxy.";
  }
}

async function renderPagedImage(source) {
  setActivePane("img");

  const manifest = await fetchJson(source.manifestUrl);
  const canvases = manifest.items || [];
  const idx = Math.min(source.pageIndex ?? 0, canvases.length - 1);
  const canvas = canvases[idx];

  const body = findPaintingBody(canvas);
  if (!body || body.type !== "Image") throw new Error("No Image painting body found");

  panes.img.src = body.id;
  hudTitle.textContent = source.title;
  hudMeta.textContent = `Manifest: ${iiifLabel(manifest.label)} • Canvas ${idx + 1}/${canvases.length}`;
}

async function renderAudio(source) {
  setActivePane("audio");

  const manifest = await fetchJson(source.manifestUrl);
  const canvas = manifest.items?.[0];
  const soundBody = findPaintingBody(canvas);

  // This recipe also includes an accompanyingCanvas with a score image. :contentReference[oaicite:5]{index=5}
  const acc = canvas?.accompanyingCanvas;
  const accPainting = findPaintingBody(acc);

  panes.audio.src = soundBody?.id || "";
  panes.audioBackdrop.src = accPainting?.id || "";

  hudTitle.textContent = source.title;
  hudMeta.textContent = `Duration: ${canvas?.duration?.toFixed?.(1) ?? "?"}s`;

  // Autoplay attempts are often blocked. Browsers love control.
  panes.audio.play().catch(() => {});
}

async function renderVideo(source) {
  setActivePane("video");

  const manifest = await fetchJson(source.manifestUrl);
  const canvas = manifest.items?.[0];
  const videoBody = findPaintingBody(canvas);

  // Video painting body comes straight from the cookbook example. :contentReference[oaicite:6]{index=6}
  panes.video.src = videoBody?.id || "";
  hudTitle.textContent = source.title;
  hudMeta.textContent = `Duration: ${canvas?.duration?.toFixed?.(1) ?? "?"}s`;

  panes.video.currentTime = 0;
  panes.video.play().catch(() => {});
}

/** ---------- Scrolly wiring ---------- **/

function buildSteps() {
  SOURCES.forEach((s, i) => {
    const div = document.createElement("div");
    div.className = "step";
    div.dataset.stepIndex = String(i);
    div.innerHTML = `<h2>${s.title}</h2><p>${s.body}</p>`;
    stepsEl.appendChild(div);
  });
}

function animateStepText(stepEl) {
  gsap.fromTo(
    stepEl,
    { opacity: 0.5, y: 14 },
    {
      opacity: 1,
      y: 0,
      scrollTrigger: {
        trigger: stepEl,
        start: "top 75%",
        end: "top 55%",
        scrub: true,
      },
    }
  );
}

async function activate(i) {
  const s = SOURCES[i];
  document.querySelectorAll(".step").forEach((el) => {
    el.classList.toggle("is-active", Number(el.dataset.stepIndex) === i);
  });

  if (s.kind === "map") return renderMap(s);
  if (s.kind === "iiif-image-paged") return renderPagedImage(s);
  if (s.kind === "iiif-audio") return renderAudio(s);
  if (s.kind === "iiif-video") return renderVideo(s);
}

function wireScroll() {
  const stepEls = Array.from(document.querySelectorAll(".step"));

  stepEls.forEach((el) => {
    const idx = Number(el.dataset.stepIndex);

    ScrollTrigger.create({
      trigger: el,
      start: "top 65%",
      end: "bottom 35%",
      onEnter: () => activate(idx),
      onEnterBack: () => activate(idx),
    });

    animateStepText(el);
  });

  // start
  activate(0);
}

buildSteps();
wireScroll();
