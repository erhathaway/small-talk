import type { Identity } from "../../types/auth";
declare global {
  namespace App {
    interface Locals {
      user: Identity | null;
      development: boolean;
    }
  }
}
