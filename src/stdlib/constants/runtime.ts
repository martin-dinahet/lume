export const RESULT_RUNTIME_SOURCE = `function __ls_ok(value) {
  return {
    ok: true,
    value,
    is_ok() {
      return true;
    },
    is_err() {
      return false;
    },
    unwrap() {
      return value;
    },
    unwrap_or(_fallback) {
      return value;
    },
  };
}

function __ls_err(error) {
  return {
    ok: false,
    error,
    is_ok() {
      return false;
    },
    is_err() {
      return true;
    },
    unwrap() {
      throw error;
    },
    unwrap_or(fallback) {
      return fallback;
    },
  };
}`;

export const OPTION_RUNTIME_SOURCE = `function __ls_some(value) {
  return {
    some: true,
    value,
    is_some() {
      return true;
    },
    is_none() {
      return false;
    },
    unwrap() {
      return value;
    },
    unwrap_or(_fallback) {
      return value;
    },
  };
}

function __ls_none() {
  return {
    some: false,
    is_some() {
      return false;
    },
    is_none() {
      return true;
    },
    unwrap() {
      throw new Error("called unwrap on None");
    },
    unwrap_or(fallback) {
      return fallback;
    },
  };
}`;

export const DISPLAY_RUNTIME_SOURCE = `function __ls_display(value) {
  if (value && typeof value === "object" && "some" in value) {
    return value.is_some() ? \`Some(\${__ls_display(value.unwrap())})\` : "None";
  }

  if (value && typeof value === "object" && "ok" in value) {
    return value.is_ok() ? \`Ok(\${__ls_display(value.unwrap())})\` : \`Err(\${__ls_display(value.error)})\`;
  }

  return value;
}`;
