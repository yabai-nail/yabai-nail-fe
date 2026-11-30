import { describe, expect, it, vi } from "vitest";

import { renderSite } from "@/components/site/test-utils";
import { createSiteTranslator } from "@/i18n/site/translator";
import { ApiClientError } from "@/service";
import { _CustomerLoginDialog, formatCountdown, type CustomerLoginDialogData } from "./component";
import { messageFor } from "./index";

const VI_DIACRITICS = /[ăâđêôơưàáảãạằắẳẵặầấẩẫậèéẻẽẹềếểễệìíỉĩịòóỏõọồốổỗộờớởỡợùúủũụừứửữựỳýỷỹỵ]/i;

const on = {
  setOpen: vi.fn(),
  changePhone: vi.fn(),
  changeCode: vi.fn(),
  submitPhone: vi.fn(),
  submitCode: vi.fn(),
  resend: vi.fn(),
  backToPhone: vi.fn(),
};

const apiError = (code: string) => new ApiClientError({ code, message: "Khong tim thay." });

describe("login dialog error lines", () => {
  const tVi = createSiteTranslator("vi", "site.shell.login");
  const tJa = createSiteTranslator("ja", "site.shell.login");

  it("keeps today's Vietnamese lines for the known codes", () => {
    expect(messageFor(apiError("PHONE_INVALID"), tVi)).toBe("Số điện thoại không hợp lệ. Hãy nhập theo dạng 0912345678.");
    expect(messageFor(apiError("OTP_SEND_LIMIT_REACHED"), tVi)).toBe(
      "Bạn đã yêu cầu quá nhiều mã OTP. Vui lòng thử lại sau khoảng một giờ.",
    );
    expect(messageFor(apiError("NETWORK_ERROR"), tVi)).toBe("Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.");
    expect(messageFor(new Error("boom"), tVi)).toBe("Không thể đăng nhập. Vui lòng thử lại.");
  });

  it("never shows the API message: an unknown code gets the generic line", () => {
    expect(messageFor(apiError("SOMETHING_NEW"), tVi)).toBe("Không thể đăng nhập. Vui lòng thử lại.");
    expect(messageFor(apiError("SOMETHING_NEW"), tJa)).toBe("ログインできませんでした。もう一度お試しください。");
  });

  it("speaks Japanese on ja pages, with a spaced phone example the backend accepts", () => {
    expect(messageFor(apiError("PHONE_INVALID"), tJa)).toBe(
      "電話番号が正しくありません。「090 1234 5678」の形式でご入力ください。",
    );
    expect(messageFor(apiError("PHONE_INVALID"), tJa)).not.toMatch(/\d-\d/);
    for (const code of ["PHONE_INVALID", "OTP_SEND_LIMIT_REACHED", "NETWORK_ERROR", "OTP_INVALID", "OTP_VERIFICATION_LOCKED", "OTHER"]) {
      expect(messageFor(apiError(code), tJa, "otp")).not.toMatch(VI_DIACRITICS);
    }
  });

  it("tells a wrong or expired code and a locked number apart from the generic line", () => {
    // The phone-challenge verify answers a wrong or expired code with VALIDATION_FAILED.
    expect(messageFor(apiError("VALIDATION_FAILED"), tVi, "otp")).toBe(
      "Mã OTP không đúng hoặc đã hết hạn. Vui lòng kiểm tra rồi nhập lại, hoặc gửi lại mã.",
    );
    expect(messageFor(apiError("VALIDATION_FAILED"), tJa, "otp")).toBe(
      "認証コードが正しくないか、有効期限が切れています。ご確認のうえもう一度ご入力いただくか、コードを再送信してください。",
    );
    expect(messageFor(apiError("OTP_INVALID"), tJa)).toBe(messageFor(apiError("VALIDATION_FAILED"), tJa, "otp"));
    // The fifth wrong code locks the challenge for 15 minutes.
    expect(messageFor(apiError("OTP_VERIFICATION_LOCKED"), tVi, "otp")).toBe(
      "Bạn đã nhập sai mã OTP quá nhiều lần. Vui lòng thử lại sau khoảng 15 phút.",
    );
    expect(messageFor(apiError("OTP_VERIFICATION_LOCKED"), tJa, "otp")).toContain("15分ほどたってから");
    // On the phone step, VALIDATION_FAILED is not about a code: generic line.
    expect(messageFor(apiError("VALIDATION_FAILED"), tVi)).toBe("Không thể đăng nhập. Vui lòng thử lại.");
    expect(messageFor(apiError("VALIDATION_FAILED"), tJa, "phone")).toBe("ログインできませんでした。もう一度お試しください。");
  });
});

describe("login dialog copy", () => {
  // The same keys the connected tier resolves.
  const copyFor = (locale: "vi" | "ja", maskedPhone: string, resendSeconds: number) => {
    const t = createSiteTranslator(locale, "site.shell.login");
    return {
      phoneTitle: t("phoneTitle"),
      otpTitle: t("otpTitle"),
      phoneLead: t("phoneLead"),
      otpLead: maskedPhone ? t("otpLead", { phone: maskedPhone }) : t("otpLeadFallback"),
      phoneLabel: t("phoneLabel"),
      phonePlaceholder: t("phonePlaceholder"),
      sending: t("sending"),
      send: t("send"),
      codeLabel: t("codeLabel"),
      codePlaceholder: t("codePlaceholder"),
      verifying: t("verifying"),
      verify: t("verify"),
      changePhone: t("changePhone"),
      resend: t("resend"),
      resendIn: t("resendIn", { time: formatCountdown(resendSeconds) }),
    };
  };

  const data = (locale: "vi" | "ja", step: "phone" | "otp"): CustomerLoginDialogData => ({
    copy: copyFor(locale, "09***78", 45),
    isOpen: true,
    step,
    phone: "",
    maskedPhone: "09***78",
    code: "",
    isSubmitting: false,
    error: null,
    resendSeconds: 45,
  });

  it("renders both steps in both locales", () => {
    for (const locale of ["vi", "ja"] as const) {
      for (const step of ["phone", "otp"] as const) {
        expect(() => renderSite(<_CustomerLoginDialog props={data(locale, step)} on={on} />, { locale })).not.toThrow();
      }
    }
  });

  it("keeps today's Vietnamese lines", () => {
    const copy = copyFor("vi", "09***78", 45);
    expect(copy.phoneLead).toBe("Nhập số điện thoại, YABAI sẽ gửi cho bạn một mã OTP.");
    expect(copy.otpLead).toBe("Mã gồm 6 chữ số đã gửi tới 09***78.");
    expect(copyFor("vi", "", 0).otpLead).toBe("Mã gồm 6 chữ số đã gửi tới số điện thoại của bạn.");
    expect(copy.phonePlaceholder).toBe("0912 345 678");
    expect(copy.resendIn).toBe("Gửi lại sau 0:45");
    expect(copy.send).toBe("Gửi mã OTP");
  });

  it("has every ja line, with the spaced phone placeholder and no Vietnamese", () => {
    const copy = copyFor("ja", "09***78", 45);
    expect(copy.phoneTitle).toBe("ログイン");
    expect(copy.otpTitle).toBe("認証コードを入力");
    expect(copy.send).toBe("認証コードを送信");
    expect(copy.codeLabel).toBe("認証コード");
    expect(copy.changePhone).toBe("電話番号を変更");
    expect(copy.phonePlaceholder).toBe("090 1234 5678");
    expect(copy.otpLead).toBe("09***78に6桁の認証コードをお送りしました。");
    expect(copyFor("ja", "", 0).otpLead).toBe("ご入力の電話番号に6桁の認証コードをお送りしました。");
    expect(copy.resendIn).toBe("再送信まで 0:45");
    for (const value of Object.values(copy)) expect(value).not.toMatch(VI_DIACRITICS);
  });
});
