const express = require("express");
const router = express.Router();
const Video = require("../models/Video");
const User = require("../models/User");
const auth = require("../middleware/auth");
const upload = require("../middleware/upload");

// Upload video
router.post(
  "/upload",
  auth,
  upload.fields([
    { name: "video", maxCount: 1 },
    { name: "thumbnail", maxCount: 1 },
  ]),
  async (req, res) => {
    try {
      const { title, description, category, duration, tags } = req.body;

      const video = new Video({
        title,
        description,
        videoUrl: req.files["video"][0].path,
        thumbnailUrl: req.files["thumbnail"][0].path,
        creator: req.user.id,
        category,
        duration: parseInt(duration),
        tags: tags ? tags.split(",") : [],
      });

      await video.save();
      await video.populate("creator", "username channelName profilePicture");

      res.status(201).json({
        success: true,
        message: "Video uploaded successfully",
        video,
      });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  }
);

// Get all videos with pagination
router.get("/", async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 20;
    const skip = (page - 1) * limit;

    const videos = await Video.find()
      .populate("creator", "username channelName profilePicture")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit);

    const total = await Video.countDocuments();

    res.json({
      videos,
      currentPage: page,
      totalPages: Math.ceil(total / limit),
      totalVideos: total,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get single video
router.get("/:id", async (req, res) => {
  try {
    const video = await Video.findById(req.params.id)
      .populate("creator", "username channelName profilePicture subscribers")
      .populate("comments.user", "username profilePicture");

    if (!video) {
      return res.status(404).json({ error: "Video not found" });
    }

    // Increment views
    video.views += 1;
    await video.save();

    res.json(video);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Like/Dislike video
router.post("/:id/like", auth, async (req, res) => {
  try {
    const video = await Video.findById(req.params.id);
    if (!video) {
      return res.status(404).json({ error: "Video not found" });
    }

    // Like/dislike logic here
    video.likes += 1;
    await video.save();

    res.json({ success: true, likes: video.likes });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Add comment
router.post("/:id/comment", auth, async (req, res) => {
  try {
    const { text } = req.body;
    const video = await Video.findById(req.params.id);

    if (!video) {
      return res.status(404).json({ error: "Video not found" });
    }

    video.comments.push({
      user: req.user.id,
      text,
      likes: 0,
    });

    await video.save();
    await video.populate("comments.user", "username profilePicture");

    res.json({
      success: true,
      comments: video.comments,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get trending videos
router.get("/category/trending", async (req, res) => {
  try {
    const videos = await Video.find()
      .sort({ views: -1, likes: -1 })
      .limit(10)
      .populate("creator", "username channelName profilePicture");

    res.json(videos);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Search videos
router.get("/search/:query", async (req, res) => {
  try {
    const query = req.params.query;
    const videos = await Video.find({
      $or: [
        { title: { $regex: query, $options: "i" } },
        { description: { $regex: query, $options: "i" } },
        { tags: { $in: [new RegExp(query, "i")] } },
      ],
    })
      .populate("creator", "username channelName profilePicture")
      .sort({ views: -1 });

    res.json(videos);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
