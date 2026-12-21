class SimBriefApi {
    static async getFltPlanUserID(userid) {
        const id = String(userid || "").trim();
        if (!/^\d{1,7}$/.test(id)) throw new Error("Invalid SimBrief Pilot ID");
        return SimBriefApi.fetchPlan("userid", id);
    }

    static async getFltPlanUsername(username) {
        const alias = String(username || "").trim();
        if (!alias) throw new Error("No SimBrief username provided");
        return SimBriefApi.fetchPlan("username", alias);
    }

    static async fetchPlan(key, value) {
        const url = SimBriefApi.url + "&" + key + "=" + encodeURIComponent(value);
        const controller = typeof AbortController === "function" ? new AbortController() : null;
        let timer;
        const timeout = new Promise((resolve, reject) => {
            timer = setTimeout(() => {
                reject(new Error("TIMEOUT"));
                if (controller) controller.abort();
            }, 15000);
        });
        try {
            const request = fetch(url, controller ? { signal: controller.signal } : {}).then(response => {
                if (!response.ok) throw response;
                return response.json();
            });
            return await Promise.race([request, timeout]);
        } finally {
            clearTimeout(timer);
        }
    }
}
SimBriefApi.url = "https://www.simbrief.com/api/xml.fetcher.php?client=horizonsim-b77w&json=v2";
