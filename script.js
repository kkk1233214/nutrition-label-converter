(() => {
  "use strict";

  const NUTRIENTS = [
    {
      key: "protein",
      label: "蛋白质",
      unit: "g",
      max: 100,
      step: 0.1,
      decimals: 1,
      nrv: 60,
      placeholder100g: "6.5",
      placeholder100kj: "1.7"
    },
    {
      key: "fat",
      label: "脂肪",
      unit: "g",
      max: 100,
      step: 0.1,
      decimals: 1,
      nrv: 60,
      placeholder100g: "3.2",
      placeholder100kj: "0.8"
    },
    {
      key: "carb",
      label: "碳水化合物",
      unit: "g",
      max: 100,
      step: 0.1,
      decimals: 1,
      nrv: 300,
      placeholder100g: "5.0",
      placeholder100kj: "1.3"
    },
    {
      key: "sodium",
      label: "钠",
      unit: "mg",
      max: 100000,
      step: 1,
      decimals: 0,
      nrv: 2000,
      placeholder100g: "55",
      placeholder100kj: "14.5"
    },
    {
      key: "sugar",
      label: "糖",
      unit: "g",
      max: 100,
      step: 0.1,
      decimals: 1,
      nrv: null,
      optional: true,
      placeholder100g: "4.5",
      placeholder100kj: "1.2"
    }
  ];

  const EXAMPLES = {
    yogurt: {
      label: "高蛋白酸奶",
      energy: 380,
      protein: 6.5,
      fat: 3.2,
      carb: 5.0,
      sodium: 55,
      sugar: 4.5
    },
    bread: {
      label: "全麦面包",
      energy: 1050,
      protein: 9.0,
      fat: 4.5,
      carb: 45.0,
      sodium: 380,
      sugar: 5.0
    },
    chips: {
      label: "薯片",
      energy: 2200,
      protein: 6.0,
      fat: 30.0,
      carb: 55.0,
      sodium: 600,
      sugar: 2.0
    }
  };

  const state = {
    mode: "to100kj",
    hasResult: false,
    lastResult: null
  };

  const els = {
    form: document.getElementById("converterForm"),
    energy: document.getElementById("energy"),
    energyHint: document.getElementById("energyHint"),
    nutrientFields: document.getElementById("nutrientFields"),
    modeHint: document.getElementById("modeHint"),
    formError: document.getElementById("formError"),
    resultBody: document.getElementById("resultBody"),
    resultBadge: document.getElementById("resultBadge"),
    summaryEnergy: document.getElementById("summaryEnergy"),
    summaryEnergyKcal: document.getElementById("summaryEnergyKcal"),
    summaryWeight: document.getElementById("summaryWeight"),
    summaryFactor: document.getElementById("summaryFactor"),
    copyBtn: document.getElementById("copyBtn"),
    csvBtn: document.getElementById("csvBtn"),
    printBtn: document.getElementById("printBtn"),
    resetBtn: document.getElementById("resetBtn"),
    toast: document.getElementById("toast")
  };

  let toastTimer = null;
  let calcTimer = null;

  const nf = (min, max) =>
    new Intl.NumberFormat("zh-CN", {
      minimumFractionDigits: min,
      maximumFractionDigits: max
    });

  const fmt = (value, decimals = 1) => {
    if (!Number.isFinite(value)) return "—";
    if (value > 0 && value < 0.01) return "<0.01";
    return nf(decimals, decimals).format(value);
  };

  const round = (value) => Number(value.toFixed(6));

  const nutrientByKey = (key) => NUTRIENTS.find((n) => n.key === key);

  function renderNutrientFields() {
    els.nutrientFields.innerHTML = NUTRIENTS.map((n) => {
      const optional = n.optional ? '<span class="optional-tag">可选</span>' : "";
      const nrv = n.nrv ? `NRV ${n.nrv} ${n.unit}` : "无 NRV";
      return `
        <div class="nutrient-row" data-key="${n.key}">
          <div class="nutrient-meta">
            <label for="nut-${n.key}">${n.label}${optional}</label>
            <span class="nutrient-nrv">${nrv}</span>
          </div>
          <div class="input-wrap">
            <input
              id="nut-${n.key}"
              name="${n.key}"
              type="number"
              inputmode="decimal"
              min="0"
              max="${n.max}"
              step="${n.step}"
              placeholder="${n.placeholder100g}"
              aria-describedby="hint-${n.key}"
            >
            <span class="input-unit">${n.unit}</span>
          </div>
          <span class="sr-only" id="hint-${n.key}">${n.label}，单位 ${n.unit}，${nrv}</span>
        </div>
      `;
    }).join("");
    updateModeUI();
  }

  function updateModeUI() {
    const isToKj = state.mode === "to100kj";
    document.querySelectorAll(".mode-btn").forEach((btn) => {
      const active = btn.dataset.mode === state.mode;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", String(active));
    });
    els.modeHint.textContent = isToKj
      ? "当前输入口径：每 100g 食品中的含量。结果会同时给出每 100kJ。"
      : "当前输入口径：每 100kJ 食品中的含量。食品能量仍按每 100g 填写，用来反推重量。";
    NUTRIENTS.forEach((n) => {
      const input = document.getElementById(`nut-${n.key}`);
      if (input) {
        input.placeholder = isToKj ? n.placeholder100g : n.placeholder100kj;
      }
    });
  }

  function updateEnergyHint() {
    const energy = Number(els.energy.value);
    if (!Number.isFinite(energy) || energy <= 0) {
      els.energyHint.textContent = "请输入食品能量（kJ/100g），例如 380。";
      return;
    }
    const kcal = energy / 4.184;
    let text = `约 ${fmt(kcal, 1)} kcal / 100g。能量是换算的基准，必须大于 0。`;
    if (energy < 20 || energy > 4000) {
      text += " 这个数值不太常见，请确认单位是否填错。";
    }
    els.energyHint.textContent = text;
  }

  function readNutrientValues() {
    const values = {};
    for (const n of NUTRIENTS) {
      const input = document.getElementById(`nut-${n.key}`);
      const raw = input ? input.value.trim() : "";
      if (raw === "") {
        values[n.key] = null;
        continue;
      }
      const value = Number(raw);
      if (!Number.isFinite(value) || value < 0) {
        return { error: `${n.label}的数值不正确，请填写 0 或正数。`, key: n.key };
      }
      if (value > n.max) {
        return { error: `${n.label}的数值超出常见范围，请检查单位。`, key: n.key };
      }
      values[n.key] = value;
    }
    return { values };
  }

  function calculate(options = {}) {
    const { notify = false } = options;
    const energy = Number(els.energy.value);

    if (!Number.isFinite(energy) || energy <= 0) {
      showError("请先填写大于 0 的食品能量（kJ/100g）。");
      els.energy.classList.add("is-invalid");
      clearResults();
      return null;
    }
    if (energy > 5000) {
      showError("食品能量看起来过高，请检查单位是否为 kJ/100g。");
      els.energy.classList.add("is-invalid");
      clearResults();
      return null;
    }
    els.energy.classList.remove("is-invalid");
    showError("");

    const read = readNutrientValues();
    if (read.error) {
      showError(read.error);
      const input = document.getElementById(`nut-${read.key}`);
      if (input) input.classList.add("is-invalid");
      clearResults();
      return null;
    }

    NUTRIENTS.forEach((n) => {
      const input = document.getElementById(`nut-${n.key}`);
      if (input) input.classList.remove("is-invalid");
    });

    const factor = 100 / energy;
    const rows = NUTRIENTS.map((n) => {
      const entered = read.values[n.key];
      let per100g;
      let per100kj;

      if (entered === null) {
        per100g = n.optional ? null : 0;
        per100kj = n.optional ? null : 0;
      } else if (state.mode === "to100kj") {
        per100g = entered;
        per100kj = entered * factor;
      } else {
        per100kj = entered;
        per100g = entered / factor;
      }

      const nrv = n.nrv && per100g !== null ? (per100g / n.nrv) * 100 : null;
      return { ...n, per100g, per100kj, nrv };
    });

    const result = {
      energy,
      kcal: energy / 4.184,
      factor,
      weightFor100kj: 10000 / energy,
      mode: state.mode,
      rows
    };

    state.lastResult = result;
    state.hasResult = true;
    renderResult(result);
    els.resultBadge.textContent = state.mode === "to100kj" ? "100g → 100kJ" : "100kJ → 100g";
    [els.copyBtn, els.csvBtn, els.printBtn].forEach((btn) => (btn.disabled = false));

    if (notify) showToast("换算完成");
    return result;
  }

  function renderResult(result) {
    els.summaryEnergy.textContent = `${fmt(result.energy, 0)} kJ`;
    els.summaryEnergyKcal.textContent = `${fmt(result.kcal, 1)} kcal / 100g`;
    els.summaryWeight.textContent = `${fmt(result.weightFor100kj, 1)} g`;
    els.summaryFactor.textContent = `× ${fmt(result.factor, result.factor < 0.01 ? 4 : 3)}`;

    const energyNrv = (result.energy / 8400) * 100;
    const rowsHtml = [
      energyRow(result, energyNrv),
      ...result.rows.map(nutrientRow)
    ].join("");

    els.resultBody.innerHTML = rowsHtml;
  }

  function energyRow(result, nrv) {
    return `
      <tr class="is-energy-row">
        <td>能量</td>
        <td>
          <span class="num-primary">${fmt(result.energy, 0)}</span> kJ
          <span class="unit">(${fmt(result.kcal, 1)} kcal)</span>
        </td>
        <td>
          <span class="num-primary">100</span> kJ
          <span class="unit">(${fmt(100 / 4.184, 1)} kcal)</span>
        </td>
        <td class="nrv-cell">${nrvCell(nrv)}</td>
      </tr>
    `;
  }

  function nutrientRow(n) {
    const unit = n.unit;
    if (n.per100g === null) {
      return `
        <tr>
          <td>${n.label}${n.optional ? '<span class="row-optional">可选</span>' : ""}</td>
          <td class="num-muted">—</td>
          <td class="num-muted">—</td>
          <td class="nrv-cell"><span class="nrv-dash">—</span></td>
        </tr>
      `;
    }

    const kjDecimals = n.key === "sodium" ? 1 : 2;
    return `
      <tr>
        <td>${n.label}</td>
        <td><span class="num-primary">${fmt(n.per100g, n.decimals)}</span><span class="unit">${unit}</span></td>
        <td>${fmt(n.per100kj, kjDecimals)}<span class="unit">${unit}</span></td>
        <td class="nrv-cell">${nrvCell(n.nrv)}</td>
      </tr>
    `;
  }

  function nrvCell(nrv) {
    if (nrv === null || !Number.isFinite(nrv)) return '<span class="nrv-dash">—</span>';
    const width = Math.min(100, Math.max(0, nrv));
    return `
      <div class="nrv-line">
        <span>${fmt(nrv, 1)}%</span>
        <span class="nrv-bar" aria-hidden="true"><span style="width:${width}%"></span></span>
      </div>
    `;
  }

  function clearResults() {
    state.hasResult = false;
    state.lastResult = null;
    els.summaryEnergy.textContent = "—";
    els.summaryEnergyKcal.textContent = "—";
    els.summaryWeight.textContent = "—";
    els.summaryFactor.textContent = "—";
    els.resultBadge.textContent = "等待输入";
    els.resultBody.innerHTML = `
      <tr class="empty-row">
        <td colspan="4">
          <div class="empty-state">
            <span class="empty-icon" aria-hidden="true">⇄</span>
            <strong>结果会出现在这里</strong>
            <span>填写左侧数据，或点击一个示例。</span>
          </div>
        </td>
      </tr>
    `;
    [els.copyBtn, els.csvBtn, els.printBtn].forEach((btn) => (btn.disabled = true));
  }

  function showError(message) {
    els.formError.textContent = message || "";
  }

  function switchMode(nextMode) {
    if (nextMode === state.mode) return;
    const energy = Number(els.energy.value);
    const currentMode = state.mode;
    const read = readNutrientValues();

    if (!Number.isFinite(energy) || energy <= 0 || read.error) {
      state.mode = nextMode;
      updateModeUI();
      calculate();
      return;
    }

    const factor = 100 / energy;
    NUTRIENTS.forEach((n) => {
      const input = document.getElementById(`nut-${n.key}`);
      if (!input) return;
      const value = read.values[n.key];
      if (value === null) {
        input.value = "";
        return;
      }
      const converted = currentMode === "to100kj" ? value * factor : value / factor;
      input.value = round(converted);
    });

    state.mode = nextMode;
    updateModeUI();
    calculate();
    showToast("已按同一食品换算，输入口径已切换");
  }

  function loadExample(key) {
    const example = EXAMPLES[key];
    if (!example) return;

    state.mode = "to100kj";
    updateModeUI();
    els.energy.value = example.energy;
    NUTRIENTS.forEach((n) => {
      const input = document.getElementById(`nut-${n.key}`);
      if (input) input.value = example[n.key] ?? "";
    });
    updateEnergyHint();
    calculate({ notify: true });
  }

  function resetForm() {
    state.mode = "to100kj";
    updateModeUI();
    els.energy.value = "";
    NUTRIENTS.forEach((n) => {
      const input = document.getElementById(`nut-${n.key}`);
      if (input) {
        input.value = "";
        input.classList.remove("is-invalid");
      }
    });
    els.energy.classList.remove("is-invalid");
    showError("");
    updateEnergyHint();
    clearResults();
    els.energy.focus();
    showToast("已重置");
  }

  function resultToText() {
    if (!state.lastResult) return "";
    const r = state.lastResult;
    const lines = [
      "营养标签换算结果",
      `输入口径：${r.mode === "to100kj" ? "每100g → 每100kJ" : "每100kJ → 每100g"}`,
      `食品能量：${fmt(r.energy, 0)} kJ/100g（${fmt(r.kcal, 1)} kcal/100g）`,
      `100 kJ 相当于：${fmt(r.weightFor100kj, 1)} g 食品`,
      "",
      "营养素\t每100g\t每100kJ\tNRV%/100g"
    ];
    lines.push(`能量\t${fmt(r.energy, 0)} kJ\t100 kJ\t${fmt((r.energy / 8400) * 100, 1)}%`);
    for (const n of r.rows) {
      if (n.per100g === null) {
        lines.push(`${n.label}\t—\t—\t—`);
      } else {
        const nrv = n.nrv ? `${fmt(n.nrv, 1)}%` : "—";
        lines.push(`${n.label}\t${fmt(n.per100g, n.decimals)} ${n.unit}\t${fmt(n.per100kj, 2)} ${n.unit}\t${nrv}`);
      }
    }
    lines.push("", "结果仅供营养标签换算与学习参考，不构成医疗、营养或消费建议。");
    return lines.join("\n");
  }

  async function copyResult() {
    const text = resultToText();
    if (!text) return;
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
      } else {
        const area = document.createElement("textarea");
        area.value = text;
        area.style.position = "fixed";
        area.style.opacity = "0";
        document.body.appendChild(area);
        area.select();
        document.execCommand("copy");
        area.remove();
      }
      showToast("结果已复制");
    } catch (error) {
      showToast("复制失败，请手动选择表格内容");
    }
  }

  function csvEscape(value) {
    const text = String(value ?? "");
    return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  }

  function exportCsv() {
    if (!state.lastResult) return;
    const r = state.lastResult;
    const rows = [
      ["营养素", "每100g", "每100kJ", "NRV%/100g"],
      ["能量", `${fmt(r.energy, 0)} kJ`, "100 kJ", `${fmt((r.energy / 8400) * 100, 1)}%`]
    ];
    for (const n of r.rows) {
      if (n.per100g === null) {
        rows.push([n.label, "—", "—", "—"]);
      } else {
        rows.push([
          n.label,
          `${fmt(n.per100g, n.decimals)} ${n.unit}`,
          `${fmt(n.per100kj, 2)} ${n.unit}`,
          n.nrv ? `${fmt(n.nrv, 1)}%` : "—"
        ]);
      }
    }
    const csv = "\ufeff" + rows.map((row) => row.map(csvEscape).join(",")).join("\r\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `营养标签换算_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast("CSV 已导出");
  }

  function showToast(message) {
    els.toast.textContent = message;
    els.toast.classList.add("is-visible");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      els.toast.classList.remove("is-visible");
    }, 2200);
  }

  function scheduleCalculate() {
    window.clearTimeout(calcTimer);
    calcTimer = window.setTimeout(() => calculate(), 180);
  }

  function init() {
    renderNutrientFields();
    updateEnergyHint();
    clearResults();

    document.querySelectorAll(".mode-btn").forEach((btn) => {
      btn.addEventListener("click", () => switchMode(btn.dataset.mode));
    });

    els.energy.addEventListener("input", () => {
      els.energy.classList.remove("is-invalid");
      updateEnergyHint();
      scheduleCalculate();
    });

    els.nutrientFields.addEventListener("input", (event) => {
      if (event.target.matches("input")) {
        event.target.classList.remove("is-invalid");
        scheduleCalculate();
      }
    });

    els.form.addEventListener("submit", (event) => {
      event.preventDefault();
      calculate({ notify: true });
    });

    els.resetBtn.addEventListener("click", resetForm);
    els.copyBtn.addEventListener("click", copyResult);
    els.csvBtn.addEventListener("click", exportCsv);
    els.printBtn.addEventListener("click", () => window.print());

    document.querySelectorAll("[data-example]").forEach((btn) => {
      btn.addEventListener("click", () => loadExample(btn.dataset.example));
    });

    const params = new URLSearchParams(window.location.search);
    const demo = params.get("demo");
    if (params.get("view") === "result") {
      document.body.classList.add("result-view");
    }
    if (demo && EXAMPLES[demo]) {
      window.setTimeout(() => loadExample(demo), 120);
    }
  }

  init();
})();



