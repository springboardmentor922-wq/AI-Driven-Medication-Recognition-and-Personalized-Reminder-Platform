function errorHandler(err, req, res, next) {
  console.error(`[Error] ${req.method} ${req.url} ->`, err);

  const statusCode = err.statusCode || (res.statusCode !== 200 ? res.statusCode : 500);

  res.status(statusCode).json({
    error: err.message || "An internal server error occurred.",
    status: statusCode,
    timestamp: new Date().toISOString(),
  });
}

module.exports = errorHandler;
