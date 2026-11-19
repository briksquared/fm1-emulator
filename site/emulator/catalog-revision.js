// Content hash for firmwares.json (private prep_bundle writes catalog-revision.txt). Public build uses ?v= pins.
(function () {
  const pending = fetch("catalog-revision.txt", { cache: "no-store" })
    .then((r) => (r.ok ? r.text() : ""))
    .then((t) => t.trim())
    .catch(() => "");
  globalThis.FM1CatalogRevision = () => pending.then((t) => t || "0");
})();