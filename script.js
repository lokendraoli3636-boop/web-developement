
/* EduCity Nepal — vanilla JavaScript application */
"use strict";

const DATA_URL = "data/data.json";
const FAVOURITES_KEY = "educityNepalFavourites";
const SUGGESTIONS_KEY = "educityNepalSuggestions";

let allRecords = [];
let favourites = new Set();
let activeFilters = { search: "", province: "", district: "", category: "", sort: "name-asc", favouritesOnly: false };

const $ = (selector) => document.querySelector(selector);
const formatNumber = (value, digits = 2) => Number(value).toLocaleString("en-IN", { maximumFractionDigits: digits });
const safeText = (value) => value === null || value === undefined || value === "" ? "Data not available" : String(value);

const loadStoredFavourites = () => {
  try {
    const stored = JSON.parse(localStorage.getItem(FAVOURITES_KEY) || "[]");
    return new Set(Array.isArray(stored) ? stored : []);
  } catch (error) {
    console.warn("Could not read saved favourites:", error);
    return new Set();
  }
};

const saveFavourites = () => {
  try { localStorage.setItem(FAVOURITES_KEY, JSON.stringify([...favourites])); }
  catch (error) { console.warn("Could not save favourites:", error); }
};

const populateFilters = (records) => {
  const provinces = [...new Set(records.map(({ province }) => province).filter(Boolean))].sort();
  const districts = [...new Set(records.map(({ district }) => district).filter(Boolean))].sort();
  const categories = [...new Set(records.map(({ wasteCategory }) => wasteCategory).filter((value) => value && value !== "Data not available"))].sort();
  const fill = (selector, values) => {
    const select = $(selector);
    values.forEach((value) => {
      const option = document.createElement("option");
      option.value = value;
      option.textContent = value;
      select.append(option);
    });
  };
  fill("#provinceFilter", provinces);
  fill("#districtFilter", districts);
  fill("#categoryFilter", categories);
};

const updateDashboard = (records) => {
  const withWaste = records.filter(({ totalWasteGenerated }) => Number.isFinite(totalWasteGenerated));
  const withCollected = records.filter(({ wasteCollected }) => Number.isFinite(wasteCollected));
  const withEfficiency = records.filter(({ collectionEfficiency }) => Number.isFinite(collectionEfficiency));
  const totalWaste = withWaste.reduce((sum, { totalWasteGenerated }) => sum + totalWasteGenerated, 0);
  const averageEfficiency = withEfficiency.length
    ? withEfficiency.reduce((sum, { collectionEfficiency }) => sum + collectionEfficiency, 0) / withEfficiency.length
    : null;

  $("#metricMunicipalities").textContent = formatNumber(records.length, 0);
  $("#metricAvailable").textContent = formatNumber(withWaste.length, 0);
  $("#metricWaste").textContent = withWaste.length ? `${formatNumber(totalWaste)} t` : "—";
  $("#metricEfficiency").textContent = averageEfficiency === null ? "N/A" : `${formatNumber(averageEfficiency)}%`;
  $("#metricEfficiency").nextElementSibling.textContent = withEfficiency.length
    ? `Mean of ${withEfficiency.length} records`
    : "No comparable verified values";
  $("#metricWaste").nextElementSibling.textContent = withWaste.length
    ? `Combined available estimates • ${withWaste.length} records`
    : "No comparable verified values";
  if (!withCollected.length) {
    $("#metricWaste").setAttribute("title", "Waste collected is not available in this dataset.");
  }
};

const getVisibleRecords = () => {
  const { search, province, district, category, sort, favouritesOnly } = activeFilters;
  let visible = allRecords.filter((record) => {
    const matchesSearch = record.municipality.toLocaleLowerCase().includes(search.toLocaleLowerCase());
    const matchesProvince = !province || record.province === province;
    const matchesDistrict = !district || record.district === district;
    const matchesCategory = !category || record.wasteCategory === category;
    const matchesFavourite = !favouritesOnly || favourites.has(record.id);
    return matchesSearch && matchesProvince && matchesDistrict && matchesCategory && matchesFavourite;
  });

  const sorters = {
    "name-asc": (a, b) => a.municipality.localeCompare(b.municipality),
    "waste-asc": (a, b) => (a.totalWasteGenerated ?? Infinity) - (b.totalWasteGenerated ?? Infinity),
    "waste-desc": (a, b) => (b.totalWasteGenerated ?? -Infinity) - (a.totalWasteGenerated ?? -Infinity),
    "year-desc": (a, b) => String(b.surveyYear).localeCompare(String(a.surveyYear))
  };
  visible = visible.sort(sorters[sort] || sorters["name-asc"]);
  return visible;
};

const renderRecords = (records) => {
  const grid = $("#recordsGrid");
  $("#resultsCount").textContent = `${records.length} of ${allRecords.length} municipalities shown`;
  if (!records.length) {
    grid.innerHTML = '<div class="empty-state"><strong>No matching municipalities found.</strong><br>Try changing your search or filters.</div>';
    return;
  }

  grid.innerHTML = records.map((record) => {
    const hasWaste = Number.isFinite(record.totalWasteGenerated);
    const isFavourite = favourites.has(record.id);
    const sourceUrl = record.source?.url || "#";
    return `<article class="record-card">
      <div class="record-top"><div><h3>${safeText(record.municipality)}</h3><p class="record-location">${safeText(record.district)} District · ${safeText(record.province)} Province</p></div>
      <button class="favourite-button" type="button" data-favourite="${record.id}" aria-label="${isFavourite ? "Remove" : "Add"} ${record.municipality} ${"from"} favourites" aria-pressed="${isFavourite}">${isFavourite ? "★" : "☆"}</button></div>
      <div class="record-stats">
        <div class="record-stat"><span>Waste generation</span><strong>${hasWaste ? `${formatNumber(record.totalWasteGenerated)} t/day` : "N/A"}</strong></div>
        <div class="record-stat"><span>Per-capita estimate</span><strong>${Number.isFinite(record.perCapitaWasteGrams) ? `${formatNumber(record.perCapitaWasteGrams)} g/day` : "N/A"}</strong></div>
      </div>
      <p class="record-detail"><b>Data period:</b> ${safeText(record.surveyYear)}</p>
      <p class="record-detail"><b>Waste category:</b> ${safeText(record.wasteCategory)}</p>
      <p class="record-detail"><b>Waste collected:</b> ${Number.isFinite(record.wasteCollected) ? `${formatNumber(record.wasteCollected)} t/day` : "Data not available"}</p>
      <p class="record-detail"><b>Collection efficiency:</b> ${Number.isFinite(record.collectionEfficiency) ? `${formatNumber(record.collectionEfficiency)}%` : "Data not available"}</p>
      <p class="record-detail"><b>Management method:</b> ${safeText(record.wasteManagementMethod)}</p>
      <p class="record-detail"><b>Record status:</b> ${safeText(record.dataStatus)}</p>
      <div class="record-source"><a href="${sourceUrl}" target="_blank" rel="noopener">View source ↗</a> · ${safeText(record.source?.organization)}</div>
    </article>`;
  }).join("");
};

const renderChartAndTable = (records) => {
  const available = records.filter(({ totalWasteGenerated }) => Number.isFinite(totalWasteGenerated))
    .sort((a, b) => b.totalWasteGenerated - a.totalWasteGenerated);
  const chart = $("#wasteChart");
  if (!available.length) {
    chart.innerHTML = "<p>No numerical waste-generation records are available for the current selection.</p>";
  } else {
    const max = Math.max(...available.map(({ totalWasteGenerated }) => totalWasteGenerated));
    chart.innerHTML = available.map(({ municipality, totalWasteGenerated }) => {
      const width = (totalWasteGenerated / max) * 100;
      return `<div class="bar-row"><span class="bar-label">${municipality}</span><div class="bar-track"><div class="bar-fill" style="width:${width.toFixed(2)}%"></div></div><span class="bar-value">${formatNumber(totalWasteGenerated)}</span></div>`;
    }).join("");
  }

  $("#comparisonBody").innerHTML = available.length ? available.map((record) => `
    <tr><td><strong>${record.municipality}</strong></td><td>${record.district}</td>
    <td>${formatNumber(record.totalWasteGenerated)}</td><td>${formatNumber(record.perCapitaWasteGrams)}</td>
    <td>${formatNumber(record.population2011, 0)}</td><td>${record.surveyYear}</td></tr>`).join("")
    : '<tr><td colspan="6">No numerical records available for this selection.</td></tr>';
};

const refreshView = () => {
  const visible = getVisibleRecords();
  renderRecords(visible);
  renderChartAndTable(visible);
};

const bindDashboardControls = () => {
  $("#searchInput").addEventListener("input", (event) => {
    activeFilters.search = event.target.value.trim();
    refreshView();
  });
  $("#provinceFilter").addEventListener("change", (event) => {
    activeFilters.province = event.target.value;
    refreshView();
  });
  $("#districtFilter").addEventListener("change", (event) => {
    activeFilters.district = event.target.value;
    refreshView();
  });
  $("#categoryFilter").addEventListener("change", (event) => {
    activeFilters.category = event.target.value;
    refreshView();
  });
  $("#sortSelect").addEventListener("change", (event) => {
    activeFilters.sort = event.target.value;
    refreshView();
  });
  $("#favouritesOnly").addEventListener("change", (event) => {
    activeFilters.favouritesOnly = event.target.checked;
    refreshView();
  });
  $("#resetFilters").addEventListener("click", () => {
    activeFilters = { search: "", province: "", district: "", category: "", sort: "name-asc", favouritesOnly: false };
    $("#searchInput").value = "";
    $("#provinceFilter").value = "";
    $("#districtFilter").value = "";
    $("#categoryFilter").value = "";
    $("#sortSelect").value = "name-asc";
    $("#favouritesOnly").checked = false;
    refreshView();
  });

  // Event delegation: favourite buttons are re-created whenever records render.
  $("#recordsGrid").addEventListener("click", (event) => {
    const button = event.target.closest("[data-favourite]");
    if (!button) return;
    const { favourite: id } = button.dataset;
    if (favourites.has(id)) favourites.delete(id);
    else favourites.add(id);
    saveFavourites();
    refreshView();
  });
};

const loadSuggestions = () => {
  try {
    const items = JSON.parse(localStorage.getItem(SUGGESTIONS_KEY) || "[]");
    return Array.isArray(items) ? items : [];
  } catch (error) {
    console.warn("Could not read saved suggestions:", error);
    return [];
  }
};

const renderSuggestions = () => {
  const items = loadSuggestions();
  $("#suggestionsList").innerHTML = items.length ? items.map((item) => `
    <article class="suggestion-item"><strong>${escapeHTML(item.municipality)}</strong> · ${escapeHTML(item.district)} · ${escapeHTML(item.year)}
    <span class="suggestion-tag">UNVERIFIED</span><br>Source: <a href="${escapeHTML(item.source)}" target="_blank" rel="noopener">${escapeHTML(item.source)}</a></article>`).join("")
    : "<p>No suggestions submitted yet.</p>";
};

const escapeHTML = (value) => String(value).replace(/[&<>"']/g, (character) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
}[character]));

const validateUpdateForm = (formData) => {
  const errors = {};
  if (!formData.municipality.trim()) errors.Municipality = "Enter a municipality name.";
  if (!formData.district.trim()) errors.District = "Enter a district.";
  const year = Number(formData.year);
  if (!formData.year || !Number.isInteger(year) || year < 1900 || year > 2100) errors.Year = "Enter a valid year between 1900 and 2100.";
  if (!formData.category) errors.Category = "Choose a waste category.";
  try {
    const url = new URL(formData.source);
    if (!["http:", "https:"].includes(url.protocol)) throw new Error("Invalid protocol");
  } catch {
    errors.Source = "Enter a valid source URL beginning with http:// or https://.";
  }
  ["generated", "collected"].forEach((field) => {
    if (formData[field] !== "" && (!Number.isFinite(Number(formData[field])) || Number(formData[field]) < 0)) {
      errors[field] = "Enter a non-negative number.";
    }
  });
  return errors;
};

const bindUpdateForm = () => {
  const form = $("#updateForm");
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(form).entries());
    const errors = validateUpdateForm(data);
    const fields = { Municipality: "municipality", District: "district", Year: "year", Category: "category", Source: "source" };
    Object.entries(fields).forEach(([key, id]) => {
      $(`#err${key}`).textContent = errors[key] || "";
      $(`#${id === "municipality" ? "formMunicipality" : id === "district" ? "formDistrict" : id === "year" ? "formYear" : id === "category" ? "formCategory" : "formSource"}`).setAttribute("aria-invalid", String(Boolean(errors[key])));
    });
    ["generated", "collected"].forEach((key) => {
      if (errors[key]) errors[key] = errors[key];
    });
    const message = $("#formMessage");
    if (Object.keys(errors).length) {
      message.textContent = Object.values(errors).join(" ");
      message.className = "form-message error";
      return;
    }

    const suggestions = loadSuggestions();
    suggestions.push({
      id: `suggestion-${Date.now()}`,
      municipality: data.municipality.trim(),
      district: data.district.trim(),
      year: Number(data.year),
      category: data.category,
      generated: data.generated === "" ? null : Number(data.generated),
      collected: data.collected === "" ? null : Number(data.collected),
      source: data.source.trim(),
      explanation: data.explanation.trim(),
      submittedAt: new Date().toISOString(),
      verificationStatus: "Unverified suggestion"
    });
    try {
      localStorage.setItem(SUGGESTIONS_KEY, JSON.stringify(suggestions));
      form.reset();
      message.textContent = "Suggestion saved in this browser as UNVERIFIED. It has not been added to the research dataset.";
      message.className = "form-message";
      renderSuggestions();
    } catch (error) {
      message.textContent = "Could not save the suggestion. Check your browser storage settings.";
      message.className = "form-message error";
    }
  });

  $("#clearSuggestions").addEventListener("click", () => {
    if (!loadSuggestions().length) return;
    if (window.confirm("Delete all locally saved unverified suggestions?")) {
      localStorage.removeItem(SUGGESTIONS_KEY);
      renderSuggestions();
    }
  });
};

const bindMobileNavigation = () => {
  const toggle = $("#menuToggle");
  const nav = $("#primaryNav");
  toggle.addEventListener("click", () => {
    const isOpen = toggle.getAttribute("aria-expanded") === "true";
    toggle.setAttribute("aria-expanded", String(!isOpen));
    toggle.setAttribute("aria-label", isOpen ? "Open navigation" : "Close navigation");
    nav.classList.toggle("open", !isOpen);
  });
  nav.addEventListener("click", (event) => {
    if (event.target.closest("a")) {
      nav.classList.remove("open");
      toggle.setAttribute("aria-expanded", "false");
      toggle.setAttribute("aria-label", "Open navigation");
    }
  });

  const sections = [...document.querySelectorAll("main section[id]")];
  const links = [...nav.querySelectorAll("a")];
  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        links.forEach((link) => link.classList.toggle("active", link.getAttribute("href") === `#${entry.target.id}`));
      }
    });
  }, { rootMargin: "-30% 0px -60% 0px" });
  sections.forEach((section) => observer.observe(section));
};

const init = async () => {
  favourites = loadStoredFavourites();
  bindDashboardControls();
  bindUpdateForm();
  bindMobileNavigation();
  renderSuggestions();

  try {
    const response = await fetch(DATA_URL);
    if (!response.ok) throw new Error(`Dataset request failed: ${response.status}`);
    const dataset = await response.json();
    if (!dataset || !Array.isArray(dataset.records)) throw new Error("The JSON dataset does not contain a records array.");
    allRecords = dataset.records;
    populateFilters(allRecords);
    updateDashboard(allRecords);
    refreshView();
  } catch (error) {
    console.error("Unable to load EduCity Nepal data:", error);
    $("#recordsGrid").innerHTML = '<div class="empty-state"><strong>Municipal data could not be loaded.</strong><br>Run this project through VS Code Live Server (not by opening index.html directly) and check that data/data.json exists.</div>';
    $("#resultsCount").textContent = "Dataset loading error";
    $("#wasteChart").textContent = "Chart unavailable because the dataset could not be loaded.";
    $("#comparisonBody").innerHTML = '<tr><td colspan="6">Dataset could not be loaded.</td></tr>';
  }
};

document.addEventListener("DOMContentLoaded", init);
const DATA_URL = "data.json";