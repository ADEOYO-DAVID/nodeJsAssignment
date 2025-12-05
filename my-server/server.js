const http = require("http");
const fs = require("fs");
const path = require("path");


function readItems() {
  try {
    const data = fs.readFileSync(path.join(__dirname, "items.json"), "utf8");
    return JSON.parse(data || "[]");
  } catch (err) {
    return [];
  }
}


function writeItems(items) {
  fs.writeFileSync(
    path.join(__dirname, "items.json"),
    JSON.stringify(items, null, 2)
  );
}


function sendJSON(res, status, data) {
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify({ success: status < 400, data }));
}


const server = http.createServer((req, res) => {
  
  
  if (req.method === "GET" && req.url.endsWith(".html") || req.url === "/") {
    let filePath;

    if (req.url === "/" || req.url === "/index.html") {
      filePath = path.join(__dirname, "public", "index.html");
    } else {
      filePath = path.join(__dirname, "public", req.url);
    }

    fs.readFile(filePath, (err, data) => {
      if (err) {
        const notFoundPath = path.join(__dirname, "public", "404.html");
        res.writeHead(404, { "Content-Type": "text/html" });
        return res.end(fs.readFileSync(notFoundPath));
      }

      res.writeHead(200, { "Content-Type": "text/html" });
      return res.end(data);
    });

    return;
  }

  
  if (req.url.startsWith("/api/items")) {
    let items = readItems();

    
    if (req.method === "GET" && req.url === "/api/items") {
      return sendJSON(res, 200, items);
    }

    
    if (req.method === "GET") {
      const id = req.url.split("/").pop();
      const item = items.find((i) => i.id == id);

      if (!item) return sendJSON(res, 404, "Item not found");
      return sendJSON(res, 200, item);
    }

    
    let body = "";
    req.on("data", (chunk) => {
      body += chunk.toString();
    });

    req.on("end", () => {
      let input = {};
      try {
        input = JSON.parse(body || "{}");
      } catch (err) {
        return sendJSON(res, 400, "Invalid JSON");
      }

      
      if (req.method === "POST" && req.url === "/api/items") {
        const { name, price, size } = input;

        if (!name || !price || !size)
          return sendJSON(res, 400, "All fields (name, price, size) are required");

        const newItem = {
          id: Date.now(),
          name,
          price,
          size
        };

        items.push(newItem);
        writeItems(items);

        return sendJSON(res, 201, newItem);
      }

      
      if (req.method === "PUT") {
        const id = req.url.split("/").pop();
        const index = items.findIndex((i) => i.id == id);

        if (index === -1) return sendJSON(res, 404, "Item not found");

        items[index] = { ...items[index], ...input };
        writeItems(items);

        return sendJSON(res, 200, items[index]);
      }

      
      if (req.method === "DELETE") {
        const id = req.url.split("/").pop();
        const index = items.findIndex((i) => i.id == id);

        if (index === -1) return sendJSON(res, 404, "Item not found");

        const removed = items.splice(index, 1)[0];
        writeItems(items);

        return sendJSON(res, 200, removed);
      }

      
      sendJSON(res, 404, "Invalid API endpoint");
    });

    return;
  }

  
  sendJSON(res, 404, "Route not found");
});

// Start Server
server.listen(3000, () => {
  console.log("Server running on port 3000");
});

