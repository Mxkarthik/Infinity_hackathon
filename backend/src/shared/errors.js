function invalidRequest(res, issues) {
  return res.status(400).json({
    status: "error",
    code: "INVALID_REQUEST",
    message: "Invalid planning request.",
    issues: issues.map(({ path, code, message }) => ({ path, code, message })),
  });
}

function internalError(res) {
  return res.status(500).json({
    status: "error",
    code: "INTERNAL_ERROR",
    message: "Unable to evaluate the planning request.",
  });
}

module.exports = { invalidRequest, internalError };
