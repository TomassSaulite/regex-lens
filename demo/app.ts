import { why, format } from "../src/index.js";
self.onmessage = ({ data: [pattern, flags, input] }) => {
  try {
    self.postMessage(format(why(new RegExp(pattern, flags), input), input));
  } catch (error) {
    self.postMessage(String(error));
  }
};
