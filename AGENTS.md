# FED3 Bandit Analyzer developer guide

Static GitHub Pages application; no build step. Read app.js for application logic, styles.css for main styling, and index.html for markup and script order. Do not load or edit vendor files for ordinary changes. Libraries are pinned local copies; preserve their order and licenses. Small embedded SVG styles remain in index.html.

## Function map (app.js)
- Upload and parsing: load, parse, readKey, keyView, match, keyRow.
- Behavioral analysis: trials, rev, behavior, calc, modelStats, fit.
- Slicing: sliceRows, sliceFile, qcSlice, meetsWindow, analyzed, slicer, windowControl.
- Quality control: qcReport, qcWarnings, investigationWarnings, investigationPlot, investigationList, setExclude, reasons, exportKeyRow.
- Plotting and statistics: plotMetric, barTest, reversalBand, revChart, statistics.
- Circadian: circProfile, circadian, drawCircadian, circPhasePlot.
- Meals: secondsOK, mealData, mealMetrics, mealAnalysis.
- Correlations: metadataNumber, correlationFit, correlationMatrix.
- UI and exports: bind, switchTab, render, refresh, dashboard, exportPlots.

Preserve scientific calculations and exclusion semantics unless explicitly requested. Keep existing version convention in index.html; bump patch for fixes and refactors. Test upload, slicing, QC, exclusions/key export, analysis tabs and plot exports after changes. Keep changes focused. The site uses relative local assets; downloading index.html alone is no longer a standalone offline copy.
