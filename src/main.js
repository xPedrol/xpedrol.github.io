import "./style.css";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { createTerrain } from "./terrain.js";

gsap.registerPlugin(ScrollTrigger);

const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/* ---------- relevo 3D ---------- */
const canvas = document.querySelector(".hero__terrain");
const terrain = canvas ? createTerrain(canvas, { reducedMotion: reduced }) : null;

if (terrain) {
  // só anima enquanto o topo está visível
  const io = new IntersectionObserver(([entry]) => {
    entry.isIntersecting ? terrain.start() : terrain.stop();
  });
  io.observe(document.querySelector(".hero"));

  ScrollTrigger.create({
    trigger: ".hero",
    start: "top top",
    end: "bottom top",
    scrub: true,
    onUpdate: (self) => terrain.setScroll(self.progress),
  });
}

/* ---------- abertura: o único momento coreografado ---------- */
if (!reduced) {
  const tl = gsap.timeline({ defaults: { ease: "expo.out" } });
  if (terrain) {
    tl.to(terrain.uniforms.uReveal, { value: 1, duration: 3.2, ease: "power2.inOut" }, 0);
  }
  tl.from(".hero__name .line__inner", { yPercent: 105, duration: 1.4, stagger: 0.12 }, 0.35)
    .from(".hero__coords span", { opacity: 0, y: 8, duration: 0.8, stagger: 0.08 }, 0.9)
    .from(".hero__role", { opacity: 0, y: 16, duration: 1 }, 1.05)
    .from(".hero__links li", { opacity: 0, y: 16, duration: 0.9, stagger: 0.08 }, 1.15)
    .from(".topbar", { opacity: 0, duration: 1 }, 1.2)
    .from(".hero__hint", { opacity: 0, duration: 1 }, 1.6);
}

/* ---------- barra fixa ganha fundo depois do topo ---------- */
const topbar = document.querySelector(".topbar");
ScrollTrigger.create({
  start: () => window.innerHeight * 0.85,
  onToggle: (self) => topbar.classList.toggle("is-solid", self.isActive),
});

/* ---------- trajetória: a linha de ouro acompanha a leitura ---------- */
const list = document.querySelector(".journey__list");
const stops = gsap.utils.toArray(".stop");
if (list) {
  if (reduced) {
    stops.forEach((s) => s.classList.add("is-active"));
  } else {
    list.style.setProperty("--progress", 0);
    ScrollTrigger.create({
      trigger: list,
      start: "top 65%",
      end: "bottom 65%",
      scrub: 0.4,
      onUpdate: (self) => list.style.setProperty("--progress", self.progress.toFixed(4)),
    });
    stops.forEach((stop) => {
      ScrollTrigger.create({
        trigger: stop,
        start: "top 65%",
        onEnter: () => stop.classList.add("is-active"),
        onLeaveBack: () => stop.classList.remove("is-active"),
      });
    });
  }
}

/* ---------- índice de projetos: prévia segue o cursor ---------- */
const preview = document.querySelector(".preview");
const previewImg = preview?.querySelector("img");
const canHover = window.matchMedia("(hover: hover) and (min-width: 821px)").matches;

if (preview && canHover) {
  const xTo = gsap.quickTo(preview, "x", { duration: reduced ? 0 : 0.5, ease: "power3" });
  const yTo = gsap.quickTo(preview, "y", { duration: reduced ? 0 : 0.5, ease: "power3" });
  const w = () => preview.offsetWidth;
  const h = () => preview.offsetHeight;

  // pré-carrega as imagens para a troca ser instantânea
  document.querySelectorAll("#index a").forEach((a) => {
    const img = new Image();
    img.src = a.dataset.img;
  });

  let current = null;
  let last = { x: 0, y: 0 };

  // decide pelo elemento sob o cursor, assim a prévia some também quando a página rola
  function update(x, y) {
    const link = document.elementFromPoint(x, y)?.closest("#index a") ?? null;
    if (link === current) return;
    current = link;
    if (link) {
      previewImg.src = link.dataset.img;
      gsap.to(preview, { opacity: 1, scale: 1, duration: 0.3, ease: "power2.out", overwrite: "auto" });
    } else {
      gsap.to(preview, { opacity: 0, scale: 0.94, duration: 0.25, ease: "power2.in", overwrite: "auto" });
    }
  }

  window.addEventListener("pointermove", (e) => {
    last = { x: e.clientX, y: e.clientY };
    xTo(Math.min(e.clientX + 28, window.innerWidth - w() - 16));
    yTo(e.clientY - h() / 2);
    update(e.clientX, e.clientY);
  }, { passive: true });
  window.addEventListener("scroll", () => update(last.x, last.y), { passive: true });
  gsap.set(preview, { scale: 0.94 });
}

/* recalcula gatilhos quando as fontes chegam */
document.fonts?.ready.then(() => ScrollTrigger.refresh());

/* ---------- formulário: envia pelo Web3Forms ---------- */
// Chave pública gerada em https://web3forms.com. Vazia, o formulário abre o app de e-mail.
const WEB3FORMS_KEY = "19938d2b-b860-406c-9094-b3defe11e1a1";
const form = document.getElementById("contact-form");
if (form) {
  const TO = "pedrolucassantosferreira426@gmail.com";
  const status = document.getElementById("form-status");
  const fields = [
    { el: form.nome, err: "f-nome-erro", ok: (v) => v.trim().length > 0 },
    { el: form.email, err: "f-email-erro", ok: (v) => !v.trim() || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim()) },
    { el: form.mensagem, err: "f-msg-erro", ok: (v) => v.trim().length > 0 },
  ];

  function check(f) {
    const valid = f.ok(f.el.value);
    const err = document.getElementById(f.err);
    err.hidden = valid;
    f.el.setAttribute("aria-invalid", String(!valid));
    if (valid) f.el.removeAttribute("aria-describedby");
    else f.el.setAttribute("aria-describedby", f.err);
    return valid;
  }
  fields.forEach((f) => f.el.addEventListener("blur", () => { if (f.el.value) check(f); }));
  fields.forEach((f) => f.el.addEventListener("input", () => { if (f.el.getAttribute("aria-invalid") === "true") check(f); }));

  const button = form.querySelector("button[type=submit]");
  const buttonText = button.textContent;
  let sending = false;

  function setStatus(text, { done = false, link = null } = {}) {
    status.textContent = text;
    status.classList.toggle("is-done", done);
    if (link) {
      const a = document.createElement("a");
      a.href = link;
      a.textContent = "Enviar pelo aplicativo de e-mail";
      status.append(" ", a);
    }
  }

  function setSending(on) {
    sending = on;
    button.setAttribute("aria-disabled", String(on));
    button.textContent = on ? "Enviando..." : buttonText;
  }

  if (WEB3FORMS_KEY) setStatus("Sua mensagem será enviada diretamente para o meu e-mail.");

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (sending) return;
    const invalid = fields.filter((f) => !check(f));
    if (invalid.length) { setStatus(""); invalid[0].el.focus(); return; }

    const nome = form.nome.value.trim();
    const email = form.email.value.trim();
    const mensagem = form.mensagem.value.trim();
    const subject = `Contato pelo portfólio: ${nome}`;
    const body = [mensagem, "", nome, email].join("\n").trim();
    const mailto = `mailto:${TO}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

    if (!WEB3FORMS_KEY) {
      window.location.href = mailto;
      setStatus("Conclua o envio no seu aplicativo de e-mail. Caso ele não tenha sido aberto, escreva para o endereço acima.", { done: true });
      return;
    }

    setSending(true);
    setStatus("Enviando sua mensagem...");
    try {
      const res = await fetch("https://api.web3forms.com/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          access_key: WEB3FORMS_KEY,
          subject,
          from_name: "Portfólio",
          name: nome,
          ...(email && { email }),
          message: mensagem,
          botcheck: form.botcheck.checked,
        }),
        signal: AbortSignal.timeout(15000),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.message || `HTTP ${res.status}`);
      form.reset();
      setStatus("Mensagem enviada. Obrigado pelo contato!", { done: true });
    } catch (err) {
      console.error("Falha no envio do formulário:", err);
      setStatus("Não foi possível confirmar o envio. Tente novamente ou use outra opção:", { link: mailto });
    } finally {
      setSending(false);
    }
  });
}
