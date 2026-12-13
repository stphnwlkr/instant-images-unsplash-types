# Search Types for Instant Images

A WordPress companion plugin that adds Illustrations, Users, and Collections to the Unsplash picker in Instant Images.

## Setup

1. Install and activate Instant Images.
2. Install the companion plugin ZIP from Releases and activate it.
3. Go to **Settings → Instant Images Search Types** and enter an Unsplash developer access key.
4. Search in **Media → Instant Images**, then use **Type** to switch result types.

Native Photos continues to use Instant Images’ authentication. The companion uses its own key on the server for the three added search types, which share that key’s Unsplash API quota.

Illustration results support orientation and color filters, pagination, and Media Library imports. Users and Collections open galleries in the picker. **Search Unsplash+** carries the current photo or illustration query to Unsplash.

## Updates

Starting with 0.1.1, stable GitHub releases with a versioned plugin ZIP appear in WordPress’s normal plugin updates. Sites using 0.1.0 need a one-time ZIP upload through **Plugins → Add Plugin → Upload Plugin** to install the updater.

## Screenshots

**Search and filter Unsplash illustrations inside Instant Images**

![Instant Images showing botanical illustration results, orientation and color filters, and creator attribution](screenshots/illustration-search.png)

**Edit attachment details before importing**

![Instant Images showing the filename, title, and alt text fields and Upload button on an illustration](screenshots/edit-image-details.png)
