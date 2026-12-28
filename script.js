"use strict";

// Navigation
const el = id => document.getElementById(id);
const nav = el("nav");
const menu = el("menu");
const anchors = [...nav.querySelectorAll("a")];

function toggleMenu(open) {
  nav.classList.toggle("open", open);
  menu.setAttribute("aria-expanded", String(open));
}
menu.onclick = () => toggleMenu(!nav.classList.contains("open"));
document.addEventListener("click", event => {
  if (!menu.contains(event.target)) toggleMenu(false);
});
document.addEventListener("keydown", event => {
  if (event.key === "Escape" && nav.classList.contains("open")) {
    toggleMenu(false);
    menu.focus();
  }
});

function trackSection() {
  const atBottom = innerHeight + scrollY >= document.documentElement.scrollHeight - 4;
  const visible = anchors.filter(a => document.querySelector(a.hash).getBoundingClientRect().top <= 112);
  const current = atBottom ? anchors.at(-1) : visible.at(-1) || anchors[0];
  anchors.forEach(a => {
    if (a === current) a.setAttribute("aria-current", "location");
    else a.removeAttribute("aria-current");
  });
}
window.addEventListener("scroll", trackSection, {passive: true});
window.addEventListener("resize", trackSection);
trackSection();

// Edit publication records in publications.json. The list sorts by year automatically.
const pageSize = 8;
const query = el("query");
const topic = el("topic");
const date = el("date");
const results = el("results");
const more = el("more");
const reset = el("reset");
const statusLine = el("status");
let papers = [];
let limit = pageSize;

function normalize(text) {
  return text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ageing/g, "aging");
}
function make(tag, className, content) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (content !== undefined) node.textContent = content;
  return node;
}
function icon(id) {
  return '<svg class="icon" aria-hidden="true"><use href="#' + id + '"/></svg>';
}

function paperRow(paper) {
  const item = make("article", "paper");
  const year = make("span", "year", paper.year);
  const body = make("div");
  const heading = make("h3");
  const tools = make("aside");
  const url = paper.doi ? "https://doi.org/" + paper.doi : "";
  if (url) {
    const link = make("a", "", paper.title);
    link.href = url;
    link.target = "_blank";
    link.rel = "noopener";
    heading.append(link);
    const doi = link.cloneNode(false);
    doi.innerHTML = icon("chain") + " DOI";
    doi.setAttribute("aria-label", "Open DOI for " + paper.title);
    tools.append(doi);
  } else {
    heading.textContent = paper.title;
  }
  const authors = make("p", "authors", paper.authors);
  const meta = make("p", "meta", paper.venue);
  meta.append(make("span", "", paper.kind));
  body.append(heading, authors, meta);

  const copy = make("button");
  copy.innerHTML = icon("copy") + " Cite";
  copy.setAttribute("aria-label", "Copy citation for " + paper.title);
  copy.onclick = async () => {
    const text = paper.authors + " (" + paper.year + "). " + paper.title + ". " + paper.venue + "." + (url ? " " + url : "");
    try {
      await navigator.clipboard.writeText(text);
      copy.textContent = "Copied";
      setTimeout(() => { copy.innerHTML = icon("copy") + " Cite"; }, 2000);
    } catch {
      let box = body.querySelector("textarea");
      if (!box) {
        box = make("textarea");
        box.readOnly = true;
        box.setAttribute("aria-label", "Citation to copy");
        box.value = text;
        body.append(box);
      }
      box.focus();
      box.select();
    }
  };
  tools.append(copy);
  item.append(year, body, tools);
  return item;
}

function render(extend = false) {
  if (!papers.length) return;
  if (!extend) limit = pageSize;
  const words = normalize(query.value.trim()).split(/\s+/);
  const chosen = papers.filter(p => {
    if (topic.value === "featured" ? !p.selected : topic.value && !p.tags.includes(topic.value)) return false;
    if (date.value && String(p.year) !== date.value) return false;
    const text = normalize([p.title, p.authors, p.venue, p.year, p.kind, p.doi, ...p.tags].join(" "));
    return words.every(word => text.includes(word));
  });
  const list = chosen.slice(0, limit);
  results.replaceChildren(...list.map(paperRow));
  if (extend) results.children[limit - pageSize]?.querySelector("a,button")?.focus({preventScroll: true});
  const count = chosen.length;
  more.hidden = count <= limit;
  statusLine.textContent = "Showing " + list.length + " of " + count + (count === 1 ? " publication" : " publications");
  if (topic.value === "featured" && count <= limit) {
    statusLine.textContent = count + (count === 1 ? " selected publication" : " selected publications");
  }
  if (!count) statusLine.textContent = "No matching publications. Try another title, author or year.";
  reset.hidden = !topic.value && !date.value && !query.value;
  reset.textContent = topic.value === "featured" ? "Show all " + papers.length + " publications" : "Clear filters";
}

function choose(value) {
  topic.value = value;
  query.value = "";
  date.value = "";
  render();
}
function search() {
  if (topic.value === "featured") topic.value = "";
  render();
}
query.oninput = search;
date.onchange = search;
topic.onchange = () => topic.value === "featured" ? choose("featured") : render();
more.onclick = () => { limit += pageSize; render(true); };
reset.onclick = () => { choose(""); query.focus({preventScroll: true}); };
document.querySelectorAll(".topic").forEach(button => {
  button.onclick = () => {
    choose(button.dataset.topic);
    location.hash = "publications";
    el("publications").scrollIntoView();
    if (papers.length) topic.focus({preventScroll: true});
  };
});

// Validate the records before showing the archive.
function showPapers(records) {
  if (!Array.isArray(records) || !records.length) throw Error("An array of publications is required.");
  records.forEach((p, index) => {
    const fields = ["title", "authors", "venue", "kind", "doi"];
    if (!p || fields.some(key => typeof p[key] !== "string") ||
        !Number.isInteger(p.year) || typeof p.selected !== "boolean" ||
        !Array.isArray(p.tags) || !p.tags.every(tag => ["EEG", "Stimulation", "Cognition", "Individualization"].includes(tag))) {
      throw Error("Check the fields in entry " + (index + 1) + ".");
    }
    p.doi = p.doi.trim().replace(/^https?:\/\/(dx\.)?doi\.org\//i, "");
  });
  papers = records.sort((a, b) => b.year - a.year);
  date.replaceChildren(new Option("All years", ""));
  for (const year of new Set(papers.map(p => p.year))) date.add(new Option(year, year));
  document.querySelector(".tools").hidden = false;
  choose(topic.value === "featured" && !papers.some(p => p.selected) ? "" : topic.value);
}

async function loadArchive() {
  const local = location.protocol === "file:";
  try {
    let source;
    if (local) {
      // Browsers restrict reading adjacent JSON files when opened from Finder.
      el("local-preview").hidden = false;
      const picker = el("local-papers");
      picker.onchange = loadArchive;
      if (!picker.files.length) return;
      source = await picker.files[0].text();
    } else {
      statusLine.textContent = "Loading publications…";
      const response = await fetch("./publications.json", {cache: "no-cache"});
      if (!response.ok) throw Error("The publication list could not be loaded.");
      source = await response.text();
    }
    showPapers(JSON.parse(source));
  } catch (error) {
    papers = [];
    results.replaceChildren();
    more.hidden = reset.hidden = document.querySelector(".tools").hidden = true;
    statusLine.textContent = local ? "Check publications.json. " + error.message :
      "The publication list is temporarily unavailable. Please use the ORCID link above.";
    console.error(error);
  }
}
loadArchive();
