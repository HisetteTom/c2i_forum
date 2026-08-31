import { describe, expect, it } from "bun:test";
import { isAdminRole, isJuniaEmail, isStaffRole } from "./policy";

describe("Auth policy unit tests", () => {
  it("validates Junia email domain requirements", () => {
    expect(isJuniaEmail("student@junia.com")).toBe(true);
    expect(isJuniaEmail("student@sub.junia.com")).toBe(true);
    expect(isJuniaEmail("student@gmail.com")).toBe(false);
    expect(isJuniaEmail("notanemail")).toBe(false);
    expect(isJuniaEmail("")).toBe(false);
    expect(isJuniaEmail("user@notjunia.com")).toBe(false);
  });

  it("checks admin and staff roles", () => {
    expect(isAdminRole("ADMIN")).toBe(true);
    expect(isAdminRole("TECHNICIAN")).toBe(false);
    expect(isAdminRole("STUDENT")).toBe(false);

    expect(isStaffRole("ADMIN")).toBe(true);
    expect(isStaffRole("TECHNICIAN")).toBe(true);
    expect(isStaffRole("STUDENT")).toBe(false);
  });
});
