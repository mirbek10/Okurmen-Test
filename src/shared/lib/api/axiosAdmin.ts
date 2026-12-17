import axios from "axios";
import { attachCache } from "./cache";
import { API_URL, attachSession } from "./session";

export const axiosAdmin = attachCache(attachSession(axios.create({
  baseURL: API_URL,
  headers: {
    "Content-Type": "application/json",
    Accept: "*/*",
  },
}), "admin"), "admin");
