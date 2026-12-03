// Keep these literal names in sync with the SPLITTER_*_ATTRIBUTE constants
// in manager.ts; the api-doc extractor only resolves literal args.
export type SplitterDataAttributes = {
  root: 'splitter-root'
  intersection: 'splitter-start-target' | 'splitter-end-target'
}
