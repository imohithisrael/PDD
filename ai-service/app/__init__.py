from flask import Flask, jsonify

from app.config import REQUIRE_KEY, SERVICE_KEY
from app.utils.errors import ApiError


def create_app(config=None):
    app = Flask(__name__)
    app.config["MAX_CONTENT_LENGTH"] = 4 * 1024 * 1024
    if config:
        app.config.update(config)
    if app.config.get("REQUIRE_KEY", REQUIRE_KEY) and not app.config.get("SERVICE_KEY", SERVICE_KEY):
        raise RuntimeError("AI_SERVICE_KEY must be set: this service refuses to run without one when AI_REQUIRE_KEY=true")

    from app.routes.api import bp

    app.register_blueprint(bp)

    @app.errorhandler(ApiError)
    def handle_api_error(e):
        payload = {"success": False, "message": e.message, "error": {"code": e.code}}
        if e.details:
            payload["error"]["details"] = e.details
        return jsonify(payload), e.status

    @app.errorhandler(404)
    def not_found(_):
        return jsonify({"success": False, "message": "Route not found", "error": {"code": "NOT_FOUND"}}), 404

    @app.errorhandler(405)
    def not_allowed(_):
        return jsonify({"success": False, "message": "Method not allowed", "error": {"code": "METHOD_NOT_ALLOWED"}}), 405

    @app.errorhandler(413)
    def too_large(_):
        return jsonify({"success": False, "message": "Request is too large", "error": {"code": "PAYLOAD_TOO_LARGE"}}), 413

    @app.errorhandler(Exception)
    def unexpected(e):
        app.logger.exception("Unhandled error")
        return jsonify({"success": False, "message": "The AI service hit an unexpected error", "error": {"code": "INTERNAL_ERROR"}}), 500

    return app
