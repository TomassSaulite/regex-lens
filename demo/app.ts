import { why, format } from "../src/index.js";
self.onmessage = ({ data: { pattern, flags, input } }) => {
  try {
    const result = why(new RegExp(pattern, flags), input);
    self.postMessage({ result, view: format(result, input) });
  } catch (error) {
    self.postMessage({ error: String(error) });
  }
};
