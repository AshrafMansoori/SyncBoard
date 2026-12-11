
import "dotenv/config";
import app from "./app.js";
import { createDueSoonNotifications } from "./services/collaboration.service.js";

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
  console.log(`SyncBoard server running on port ${PORT}`);
});

const notifyDueSoon = () => {
  void createDueSoonNotifications().catch((error: unknown) => {
    console.error("Could not create due-soon notifications", error);
  });
};
notifyDueSoon();
setInterval(notifyDueSoon, 5 * 60 * 1000);
