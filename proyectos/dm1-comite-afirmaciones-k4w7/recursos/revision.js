/* Revisión de afirmaciones por el comité académico.
   Guarda en el navegador (localStorage) y, si hay endpoint, en la hoja de Google del proyecto. */
(function () {
  "use strict";
  var D = window.DM1_AFIRMACIONES, CFG = window.DM1_REVISION || {};
  var app = document.getElementById("rev-app");
  if (!D || !app) return;

  var CLAVE = "dm1-revision-afirmaciones-v1";
  var OPC = [["queda", "Queda"], ["ajustar", "Ajustar"], ["retirar", "Retirar"]];
  var estado = leer();          // {codigo, items:{id:{d,p,c,t}}, nuevas:{P01:"..."}, enviados:{id:t}}
  var cola = {}, temporizador = null, filtro = { p: "", pend: false };

  function leer() {
    try {
      var s = JSON.parse(localStorage.getItem(CLAVE) || "{}");
      s.items = s.items || {}; s.nuevas = s.nuevas || {}; s.enviados = s.enviados || {};
      return s;
    } catch (e) { return { items: {}, nuevas: {}, enviados: {} }; }
  }
  function guardar() { try { localStorage.setItem(CLAVE, JSON.stringify(estado)); } catch (e) { /* sin almacenamiento */ } }
  function el(tag, attrs, hijos) {
    var n = document.createElement(tag), k;
    for (k in (attrs || {})) {
      if (k === "text") n.textContent = attrs[k];
      else if (k === "class") n.className = attrs[k];
      else n.setAttribute(k, attrs[k]);
    }
    (hijos || []).forEach(function (h) { if (h) n.appendChild(h); });
    return n;
  }
  function hora() { var d = new Date(); return ("0" + d.getHours()).slice(-2) + ":" + ("0" + d.getMinutes()).slice(-2); }
  function revisada(id) { return !!(estado.items[id] && estado.items[id].d); }

  /* ---------- envío a la hoja ---------- */
  function programar(id) {
    cola[id] = true;
    clearTimeout(temporizador);
    temporizador = setTimeout(enviar, 2500);
    aviso("Guardado en este navegador a las " + hora() + (CFG.endpoint ? "; enviando…" : "."));
  }
  function filas(ids) {
    return ids.map(function (id) {
      if (id.indexOf("nueva:") === 0) {
        var p = id.slice(6);
        return { id: "NUEVA-" + p, pregunta: p, decision: "nueva", original: "", propuesta: estado.nuevas[p] || "", comentario: "" };
      }
      var a = porId[id], it = estado.items[id] || {};
      return { id: id, pregunta: a.p, decision: it.d || "", original: a.texto, propuesta: it.d === "ajustar" ? (it.p || "") : "", comentario: it.c || "" };
    });
  }
  function enviar(todo) {
    var ids = todo === true ? Object.keys(estado.items).concat(Object.keys(estado.nuevas).map(function (p) { return "nueva:" + p; })) : Object.keys(cola);
    cola = {};
    if (!CFG.endpoint || !ids.length) return Promise.resolve(false);
    if (!estado.codigo) { aviso("Escriba su código arriba para enviar a la hoja del proyecto.", true); return Promise.resolve(false); }
    var cuerpo = JSON.stringify({ proyecto: CFG.proyecto, version: D.version, codigo: estado.codigo, items: filas(ids) });
    return fetch(CFG.endpoint, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: cuerpo, redirect: "follow" })
      .then(function (r) { return r.json(); })
      .then(function (j) {
        if (!j || !j.ok) throw new Error((j && j.error) || "respuesta inesperada");
        ids.forEach(function (id) { estado.enviados[id] = Date.now(); });
        guardar(); aviso("Guardado en la hoja del proyecto a las " + hora() + " (" + j.filas + (j.filas === 1 ? " fila)." : " filas)."));
        return true;
      })
      .catch(function (e) {
        ids.forEach(function (id) { cola[id] = true; });
        aviso("No se pudo enviar a la hoja (" + e.message + "). Sus respuestas siguen guardadas en este navegador; use «Enviar todo» o descargue la copia.", true);
        return false;
      });
  }
  var barraAviso;
  function aviso(t, alerta) { if (barraAviso) { barraAviso.textContent = t; barraAviso.className = "rev-aviso" + (alerta ? " alerta" : ""); } }

  /* ---------- copia en CSV ---------- */
  function csv() {
    var ids = D.afirmaciones.map(function (a) { return a.id; }).concat(Object.keys(estado.nuevas).filter(function (p) { return estado.nuevas[p]; }).map(function (p) { return "nueva:" + p; }));
    var f = [["id", "pregunta", "decision", "original", "propuesta", "comentario"]].concat(filas(ids).map(function (r) { return [r.id, r.pregunta, r.decision, r.original, r.propuesta, r.comentario]; }));
    var txt = "\ufeff" + f.map(function (r) { return r.map(function (c) { return '"' + String(c == null ? "" : c).replace(/"/g, '""') + '"'; }).join(","); }).join("\r\n");
    var a = el("a", { href: URL.createObjectURL(new Blob([txt], { type: "text/csv;charset=utf-8" })), download: "DM1_revision_afirmaciones_" + (estado.codigo || "comite") + ".csv" });
    document.body.appendChild(a); a.click(); a.remove();
  }

  /* ---------- interfaz ---------- */
  var porId = {}; D.afirmaciones.forEach(function (a) { porId[a.id] = a; });
  var prov = {}; (D.provisionales || []).forEach(function (p) { prov[p] = true; });
  var contador, progreso;

  function pintarProgreso() {
    var n = D.afirmaciones.filter(function (a) { return revisada(a.id); }).length, t = D.afirmaciones.length;
    contador.textContent = n + " de " + t + " revisadas";
    progreso.style.width = (100 * n / t) + "%";
    Object.keys(D.preguntas).forEach(function (p) {
      var c = document.getElementById("rev-cuenta-" + p); if (!c) return;
      var l = D.afirmaciones.filter(function (a) { return a.p === p; });
      c.textContent = l.filter(function (a) { return revisada(a.id); }).length + " de " + l.length;
    });
  }

  function tarjeta(a) {
    var it = estado.items[a.id] || {};
    var caja = el("div", { class: "rev-item" + (it.d ? " hecha " + it.d : ""), id: "rev-" + a.id });
    var cab = el("div", { class: "rev-cab" }, [
      el("strong", { text: a.id }),
      a.bloque ? el("span", { class: "rev-bloque", text: a.bloque }) : null,
      a.equipo ? el("span", { class: "rev-marca", text: "Propuesta del equipo" }) : null,
      a.novedad ? el("span", { class: "rev-marca rev-novedad", text: a.novedad }) : null
    ]);
    var texto = el("p", { class: "rev-texto", text: a.texto });
    var fuentes = a.fuentes ? el("p", { class: "rev-fuentes", text: "Fuentes: " + a.fuentes }) : el("p", { class: "rev-fuentes", text: "Sin fuente citada: propuesta a partir de comentarios del panel." });
    var grupo = el("div", { class: "rev-opciones", role: "radiogroup", "aria-label": "Decisión para " + a.id });
    var prop = el("textarea", { rows: "3", "aria-label": "Redacción propuesta para " + a.id, placeholder: "Redacción propuesta" });
    var com = el("textarea", { rows: "2", "aria-label": "Comentario para " + a.id, placeholder: "Comentario (opcional; si retira la afirmación, diga por qué)" });
    var zonaProp = el("div", { class: "rev-prop" }, [el("label", { text: "Redacción propuesta" }), prop]);
    prop.value = it.p || a.texto; com.value = it.c || "";
    zonaProp.hidden = it.d !== "ajustar";

    function cambiar() {
      var sel = grupo.querySelector("input:checked");
      estado.items[a.id] = { d: sel ? sel.value : "", p: prop.value.trim(), c: com.value.trim(), t: Date.now() };
      zonaProp.hidden = !(sel && sel.value === "ajustar");
      caja.className = "rev-item" + (sel ? " hecha " + sel.value : "");
      guardar(); pintarProgreso(); programar(a.id);
    }
    OPC.forEach(function (o) {
      var inp = el("input", { type: "radio", name: "d-" + a.id, value: o[0], id: "d-" + a.id + "-" + o[0] });
      if (it.d === o[0]) inp.checked = true;
      inp.addEventListener("change", cambiar);
      grupo.appendChild(el("label", { class: "rev-op rev-op-" + o[0], for: inp.id }, [inp, el("span", { text: o[1] })]));
    });
    prop.addEventListener("change", cambiar); com.addEventListener("change", cambiar);
    [cab, texto, fuentes, grupo, zonaProp, com].forEach(function (n) { caja.appendChild(n); });
    return caja;
  }

  function seccion(p) {
    var lista = D.afirmaciones.filter(function (a) { return a.p === p && (!filtro.pend || !revisada(a.id)); });
    if (filtro.p && filtro.p !== p) return null;
    if (!lista.length && filtro.pend) return null;
    var s = el("section", { class: "rev-pregunta", id: "rev-" + p });
    s.appendChild(el("h2", {}, [document.createTextNode(p + " · " + D.preguntas[p] + " "), el("span", { class: "rev-cuenta", id: "rev-cuenta-" + p })]));
    if (prov[p]) s.appendChild(el("p", { class: "rev-nota", text: "Evidencia por ampliar: en esta pregunta todavía entran documentos de la extracción en curso; puede cambiar alguna cifra o agregarse alguna afirmación." }));
    lista.forEach(function (a) { s.appendChild(tarjeta(a)); });
    var nueva = el("textarea", { rows: "3", "aria-label": "Afirmaciones que faltan en " + p, placeholder: "¿Falta alguna afirmación en esta pregunta? Escríbala aquí, una por línea." });
    nueva.value = estado.nuevas[p] || "";
    nueva.addEventListener("change", function () { estado.nuevas[p] = nueva.value.trim(); guardar(); programar("nueva:" + p); });
    s.appendChild(el("div", { class: "rev-nueva" }, [el("label", { text: "Afirmaciones que faltan en " + p }), nueva]));
    return s;
  }

  function pintar() {
    var cont = document.getElementById("rev-lista"); cont.innerHTML = "";
    Object.keys(D.preguntas).forEach(function (p) { var s = seccion(p); if (s) cont.appendChild(s); });
    if (!cont.children.length) cont.appendChild(el("p", { text: "No hay afirmaciones pendientes con este filtro." }));
    pintarProgreso();
  }

  function montar() {
    app.innerHTML = "";
    var codigo = el("input", { type: "text", id: "rev-codigo", placeholder: "DM1-XXXX", autocomplete: "off", spellcheck: "false" });
    codigo.value = estado.codigo || "";
    codigo.addEventListener("change", function () { estado.codigo = codigo.value.trim().toUpperCase(); codigo.value = estado.codigo; guardar(); });
    var sel = el("select", { id: "rev-filtro", "aria-label": "Ir a una pregunta" }, [el("option", { value: "", text: "Todas las preguntas" })]);
    Object.keys(D.preguntas).forEach(function (p) { sel.appendChild(el("option", { value: p, text: p + " · " + D.preguntas[p] })); });
    sel.addEventListener("change", function () { filtro.p = sel.value; pintar(); });
    var chk = el("input", { type: "checkbox", id: "rev-pend" });
    chk.addEventListener("change", function () { filtro.pend = chk.checked; pintar(); });
    var bEnviar = el("button", { type: "button", class: "rev-boton", text: "Enviar todo" });
    bEnviar.addEventListener("click", function () {
      if (!CFG.endpoint) { aviso("La hoja del proyecto aún no está conectada. Descargue la copia y envíela por correo.", true); return; }
      aviso("Enviando…"); enviar(true);
    });
    var bCsv = el("button", { type: "button", class: "rev-boton secundario", text: "Descargar copia" });
    bCsv.addEventListener("click", csv);
    contador = el("strong", { class: "rev-contador" });
    progreso = el("span", {});
    barraAviso = el("p", { class: "rev-aviso", "aria-live": "polite", text: CFG.endpoint ? "Sus respuestas se guardan en este navegador y en la hoja del proyecto." : "Sus respuestas se guardan en este navegador. La hoja del proyecto aún no está conectada." });
    app.appendChild(el("div", { class: "rev-barra" }, [
      el("div", { class: "rev-fila" }, [el("label", { for: "rev-codigo", text: "Su código" }), codigo, contador]),
      el("div", { class: "rev-progreso" }, [progreso]),
      el("div", { class: "rev-fila" }, [sel, el("label", { class: "rev-check", for: "rev-pend" }, [chk, document.createTextNode(" Solo pendientes")]), bEnviar, bCsv]),
      barraAviso
    ]));
    app.appendChild(el("p", { class: "rev-version", text: "Versión de las afirmaciones: " + D.version + "." }));
    app.appendChild(el("div", { id: "rev-lista" }));
    pintar();
  }

  window.addEventListener("beforeunload", function () { if (Object.keys(cola).length) enviar(); });
  montar();
})();
