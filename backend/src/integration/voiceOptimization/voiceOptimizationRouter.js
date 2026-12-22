const express = require("express");
const { createAudioUpload } = require("../../voice/voiceRouter");
const schemas = require("./intentSchemas");
const { createVoiceOptimizationService } = require("./voiceOptimizationService");

function createVoiceOptimizationRouter(deps) {
  const router = express.Router({mergeParams:true});
  const service = createVoiceOptimizationService(deps);
  const handle = schema => async (req,res) => {
    if (schema === schemas.audio && !req.file?.size) return res.status(400).json({code:"MISSING_AUDIO"});
    const data = schema.parse(req.body);
    res.json(await service.turn(res.locals.owner,req.params.id,data,req.file));
  };
  router.post("/text",handle(schemas.text));
  router.post("/turn",createAudioUpload().single("audio"),handle(schemas.audio));
  router.post("/confirm",handle(schemas.confirm));
  router.use((err,req,res,next) => {
    if (err.name === "MulterError" || err.code === "UNSUPPORTED_AUDIO_TYPE") {
      return res.status(err.code === "LIMIT_FILE_SIZE" ? 413 : 400).json({code:"INVALID_AUDIO"});
    }
    next(err);
  });
  return router;
}

module.exports = { createVoiceOptimizationRouter };
