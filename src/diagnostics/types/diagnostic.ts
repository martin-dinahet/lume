export type Diagnostic = {
  severity: "error";
  message: string;
  primary?: DiagnosticSpan;
  notes?: DiagnosticSpan[];
  help?: string[];
};

export type DiagnosticSpan = {
  position: number;
  length: number;
  label?: string;
};
