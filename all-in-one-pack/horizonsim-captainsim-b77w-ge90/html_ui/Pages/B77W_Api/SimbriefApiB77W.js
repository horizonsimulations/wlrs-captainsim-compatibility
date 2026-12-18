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
        const response = await fetch(`${SimBriefApi.url}&${key}=${encodeURIComponent(value)}`, { cache: "no-store" });
        if (!response.ok) throw response;
        return response.json();
    }
}
SimBriefApi.url = "https://www.simbrief.com/api/xml.fetcher.php?client=horizonsim-b77w&json=v2";
