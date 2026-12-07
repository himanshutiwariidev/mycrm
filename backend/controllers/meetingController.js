const Meeting = require("../models/Meeting");
const ClientVisit = require("../models/ClientVisit");
const CallLog = require("../models/CallLog");
const { hiddenClientIds } = require("../middleware/clientOwnership");

// The branch manager never sees meetings with the super admin's own clients.
const hideFilter = async (user) => {
  const hidden = await hiddenClientIds(user);
  return hidden.length ? { clientId: { $nin: hidden } } : {};
};

exports.createMeeting = async (req, res) => {
  try {
    const { title, meetingDate, description, location, attendees } = req.body;

    if (!title || !meetingDate) {
      return res.status(400).json({ message: "Title and meeting date are required" });
    }

    const meeting = await Meeting.create({
      title,
      meetingDate,
      description,
      location,
      attendees,
      createdBy: req.user.id,
    });
    await meeting.populate("createdBy", "name email");

    return res.status(201).json({ message: "Meeting scheduled successfully", meeting });
  } catch (error) {
    console.error("Error creating meeting:", error);
    return res.status(500).json({ message: error.message || "Failed to schedule meeting" });
  }
};

exports.getMeetings = async (req, res) => {
  try {
    const meetings = await Meeting.find(await hideFilter(req.user))
      .populate("createdBy", "name email")
      .populate("salesPerson", "name")
      .sort({ meetingDate: 1 });
    return res.json(meetings);
  } catch (error) {
    console.error("Error fetching meetings:", error);
    return res.status(500).json({ message: error.message || "Failed to fetch meetings" });
  }
};

exports.updateMeeting = async (req, res) => {
  try {
    const { title, meetingDate, description, location, attendees } = req.body;
    const meeting = await Meeting.findOneAndUpdate(
      { _id: req.params.id, ...(await hideFilter(req.user)) },
      { title, meetingDate, description, location, attendees },
      { new: true, runValidators: true }
    ).populate("createdBy", "name email");

    if (!meeting) {
      return res.status(404).json({ message: "Meeting not found" });
    }

    return res.json({ message: "Meeting updated successfully", meeting });
  } catch (error) {
    console.error("Error updating meeting:", error);
    return res.status(500).json({ message: error.message || "Failed to update meeting" });
  }
};

exports.deleteMeeting = async (req, res) => {
  try {
    const meeting = await Meeting.findOneAndDelete({ _id: req.params.id, ...(await hideFilter(req.user)) });
    if (!meeting) {
      return res.status(404).json({ message: "Meeting not found" });
    }
    // A client meeting may be linked from a visit (check-in proof) or the
    // telecaller's call log: keep those records, just drop the dead link.
    if (meeting.kind === "client") {
      await Promise.all([
        ClientVisit.updateMany({ meeting: meeting._id }, { $unset: { meeting: 1 } }),
        CallLog.updateMany({ meeting: meeting._id }, { $unset: { meeting: 1 } }),
      ]);
    }
    return res.json({ message: "Meeting deleted successfully" });
  } catch (error) {
    console.error("Error deleting meeting:", error);
    return res.status(500).json({ message: error.message || "Failed to delete meeting" });
  }
};
