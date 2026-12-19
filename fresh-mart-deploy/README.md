# Fresh Mart college demo deployment

The frontend HTML and CSS are unchanged. This copy contains the frontend and backend together. It does not contain your Atlas connection string or node_modules.

## Before uploading

Review profile.html. The original page contains a name, email, phone and address in its HTML. Remove or replace any personal details you do not want public before pushing to GitHub. The displayed profile is updated by script.js after page load, but the original HTML is still public.

Use a test Atlas database and fictional details for the college demo. This project checks passwords but does not implement secure server sessions or protected customer accounts. It does not process real payments. It is not ready for real customers.

## GitHub

Create an empty GitHub repository. Open this fresh-mart-deploy folder in VS Code. In its terminal run

```powershell
git init
git add .
git status
```

Check the files listed. No .env or node_modules should be included. Then run

```powershell
git commit -m "Add Fresh Mart college demo"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/YOUR_REPOSITORY.git
git push -u origin main
```

Replace the repository URL with your own. If Git asks for your name or email, configure your Git identity first.

## Render

1. In Render choose New > Web Service and connect the GitHub repository.
2. Choose Node, Root Directory backend, Build Command npm install, Start Command npm start.
3. In Environment add MONGODB_URI with your Atlas connection string. Do not put it in GitHub. Render provides PORT automatically.
4. Deploy. Copy the onrender.com URL shown after a successful deploy.
5. Test registration with a fictional account, login, checkout and reviews.

For Atlas Network Access, add the Render service's outbound IP ranges from Connect > Outbound to the Atlas IP access list. Add your own IP too if you use Atlas locally. Products must already be seeded in the chosen database. To seed a new demo database, set its URI in your local backend/.env and run npm run seed from that local backend folder.

The Render service serves the website and API together. The new Web Service URL is separate from any existing Render static site URL.