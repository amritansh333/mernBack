const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const mobilePattern = /^\+?[0-9][0-9\s-]{6,19}$/;
const otpPattern = /^\d{6}$/;
const productSlugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const fields = [
  "firstName",
  "lastName",
  "email",
  "mobileNumber",
  "currentRoute",
];

const normalizeString = (value) =>
  typeof value === "string" ? value.trim() : "";

export const validateRequestOtpBody = (body = {}) => {
  const data = {};

  for (const field of fields) {
    data[field] = normalizeString(body[field]);

    if (!data[field]) {
      return {
        error: {
          field,
          message: `${field} is required`,
        },
      };
    }

    data.companyName = normalizeString(body.companyName) || "Not provided";
  }

  data.email = data.email.toLowerCase();
  data.sourceType =
    normalizeString(body.sourceType).toLowerCase() === "resources"
      ? "resources"
      : "product";
  data.sourcePage = normalizeString(body.sourcePage);
  data.brochureId = normalizeString(body.brochureId);
  data.brochureSlug = normalizeString(body.brochureSlug).toLowerCase();
  data.brochureName = normalizeString(body.brochureName);
  data.productId = normalizeString(body.productId);
  data.productSlug = normalizeString(body.productSlug).toLowerCase();
  data.productName = normalizeString(body.productName);

  if (!emailPattern.test(data.email)) {
    return {
      error: {
        field: "email",
        message: "Please enter a valid email address",
      },
    };
  }

  if (!mobilePattern.test(data.mobileNumber)) {
    return {
      error: {
        field: "mobileNumber",
        message: "Please enter a valid mobile number",
      },
    };
  }

  if (data.sourceType === "resources") {
    if (!data.sourcePage) data.sourcePage = "/resources";
    if (data.sourcePage !== "/resources") {
      return {
        error: {
          field: "sourcePage",
          message: "sourcePage must be /resources",
        },
      };
    }
    if (
      !data.brochureId ||
      !data.brochureSlug ||
      !data.brochureName ||
      !productSlugPattern.test(data.brochureSlug)
    ) {
      return {
        error: {
          field: "brochureSlug",
          message: "Valid resource brochure attribution is required",
        },
      };
    }
    data.currentRoute = "/resources";
    data.productId = "";
    data.productSlug = "";
    data.productName = "";
  } else {
    if (
      !data.productId ||
      !data.productSlug ||
      !data.productName ||
      !productSlugPattern.test(data.productSlug)
    ) {
      return {
        error: {
          field: "productSlug",
          message: "Valid product attribution is required",
        },
      };
    }
  }

  return { data };
};

export const validateVerifyOtpBody = (body = {}) => {
  const mobileNumber = normalizeString(body.mobileNumber);
  const otp = normalizeString(body.otp);
  const otpSessionId = normalizeString(body.otpSessionId);

  if (!mobileNumber) {
    return {
      error: {
        field: "mobileNumber",
        message: "mobileNumber is required",
      },
    };
  }

  if (!mobilePattern.test(mobileNumber)) {
    return {
      error: {
        field: "mobileNumber",
        message: "Please enter a valid mobile number",
      },
    };
  }

  if (!otp) {
    return {
      error: {
        field: "otp",
        message: "otp is required",
      },
    };
  }

  if (!otpPattern.test(otp)) {
    return {
      error: {
        field: "otp",
        message: "Please enter a valid OTP",
      },
    };
  }

  return {
    data: {
      mobileNumber,
      otp,
      otpSessionId,
    },
  };
};

export const validateResendOtpBody = (body = {}) => {
  const mobileNumber = normalizeString(body.mobileNumber);
  const otpSessionId = normalizeString(body.otpSessionId);

  if (!mobileNumber) {
    return {
      error: {
        field: "mobileNumber",
        message: "mobileNumber is required",
      },
    };
  }

  if (!mobilePattern.test(mobileNumber)) {
    return {
      error: {
        field: "mobileNumber",
        message: "Please enter a valid mobile number",
      },
    };
  }

  return {
    data: {
      mobileNumber,
      otpSessionId,
    },
  };
};

export const validateDownloadParams = (params = {}) => {
  const productSlug = normalizeString(params.productSlug).toLowerCase();

  if (!productSlug) {
    return {
      error: {
        field: "productSlug",
        message: "productSlug is required",
      },
    };
  }

  if (!productSlugPattern.test(productSlug)) {
    return {
      error: {
        field: "productSlug",
        message: "Please enter a valid productSlug",
      },
    };
  }

  return {
    data: {
      productSlug,
    },
  };
};
