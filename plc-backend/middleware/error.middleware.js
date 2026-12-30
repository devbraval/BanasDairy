export const notFoundHandler = (req, res) => {
    res.status(404).json({
        success: false,
        error: `Route not found: ${req.method} ${req.originalUrl}`
    });
};

export const errorHandler = (err, _req, res, _next) => {
    const statusCode = err.statusCode || 500;
    if (statusCode >= 500) {
        console.error("Unhandled API error:", err);
    }

    res.status(statusCode).json({
        success: false,
        error: err.message || "Internal server error"
    });
};
