#include <httplib.h>
#include <nlohmann/json.hpp>
#include <algorithm>
#include <chrono>
#include <ctime>
#include <cstdlib>
#include <filesystem>
#include <fstream>
#include <iomanip>
#include <iostream>
#include <mutex>
#include <random>
#include <set>
#include <sstream>
#include <string>
#include <vector>

using json = nlohmann::json;
using namespace std;

struct VehicleRecord {
    string reg, type, slot, entry;
    long long entryEpoch = 0;
};

static mutex dataMutex;
static const int MAX_SLOTS = 200;
static int slotCount = 12;            // changed from the Settings page
static set<string> sessions;          // tokens of signed-in users (cleared on restart)
static const string DATA_DIR = [] {
    const char* dir = getenv("PARKING_DATA_DIR");
    return dir ? string(dir) : string(".");
}();
static const string ACTIVE_FILE = DATA_DIR + "/active_records.csv";
static const string HISTORY_FILE = DATA_DIR + "/parking_history.csv";
static const string SETTINGS_FILE = DATA_DIR + "/settings.txt";

string envOr(const char* name, const string& fallback) {
    const char* value = getenv(name);
    return value ? string(value) : fallback;
}
static const string ADMIN_USER = envOr("PARKING_USERNAME", "INAZON");
static const string ADMIN_PASS = envOr("PARKING_PASSWORD", "INAZON911");

void loadSettings() {
    ifstream f(SETTINGS_FILE);
    int n = 0;
    if (f >> n && n >= 1 && n <= MAX_SLOTS) slotCount = n;
}
bool saveSettings(int n) {
    ofstream f(SETTINGS_FILE, ios::trunc);
    f << n << '\n';
    f.close();
    return !f.fail();
}
string newToken() {
    random_device rd;
    stringstream s;
    for (int i = 0; i < 8; i++) s << hex << setw(8) << setfill('0') << rd();
    return s.str();
}
string bearerToken(const httplib::Request& req) {
    string h = req.get_header_value("Authorization");
    return h.rfind("Bearer ", 0) == 0 ? h.substr(7) : "";
}
// Runs the handler only for a signed-in user.
httplib::Server::Handler secured(httplib::Server::Handler next) {
    return [next](const httplib::Request& req, httplib::Response& res) {
        bool ok;
        { lock_guard<mutex> lock(dataMutex); ok = sessions.count(bearerToken(req)) > 0; }
        if (!ok) {
            res.status = 401;
            res.set_content(R"({"error":"Please log in again."})", "application/json");
            return;
        }
        next(req, res);
    };
}

string nowText() {
    time_t t = time(nullptr);
    tm local{};
#ifdef _WIN32
    localtime_s(&local, &t);
#else
    localtime_r(&t, &local);
#endif
    stringstream s;
    s << put_time(&local, "%Y-%m-%d %H:%M:%S");
    return s.str();
}
long long nowEpoch() { return static_cast<long long>(time(nullptr)); }
string csvSafe(string s) {
    replace(s.begin(), s.end(), ',', ' ');
    replace(s.begin(), s.end(), '\n', ' ');
    replace(s.begin(), s.end(), '\r', ' ');
    return s;
}
vector<string> split(const string& line, char delim=',') {
    vector<string> out; string part; stringstream ss(line);
    while (getline(ss, part, delim)) out.push_back(part);
    return out;
}
string trim(string s) {
    auto a = s.find_first_not_of(" \t\r\n");
    if (a == string::npos) return "";
    auto b = s.find_last_not_of(" \t\r\n");
    return s.substr(a, b-a+1);
}
vector<VehicleRecord> loadActive() {
    vector<VehicleRecord> v;
    ifstream f(ACTIVE_FILE);
    string line;
    while (getline(f,line)) {
        auto p=split(line);
        if(p.size()>=5) {
            try { v.push_back({p[0],p[1],p[2],p[3],stoll(p[4])}); } catch(...) {}
        }
    }
    return v;
}
void saveActive(const vector<VehicleRecord>& v) {
    ofstream f(ACTIVE_FILE, ios::trunc);
    for(auto& r:v) f<<csvSafe(r.reg)<<','<<r.type<<','<<r.slot<<','
                      <<r.entry<<','<<r.entryEpoch<<'\n';
}
void ensureHistory() {
    ifstream f(HISTORY_FILE);
    if(!f.good()) {
        ofstream o(HISTORY_FILE);
        o<<"registration,type,slot,entry,exit,hours,fee\n";
    }
}
json recordJson(const VehicleRecord& r) {
    return {{"registration",r.reg},{"type",r.type},{"slot",r.slot},
            {"entry",r.entry},{"entryEpoch",r.entryEpoch}};
}
vector<json> historyRows() {
    ensureHistory();
    ifstream f(HISTORY_FILE); string line; vector<json> rows;
    getline(f,line);
    while(getline(f,line)) {
        auto p=split(line);
        if(p.size()>=7) rows.push_back({
            {"registration",p[0]},{"type",p[1]},{"slot",p[2]},
            {"entry",p[3]},{"exit",p[4]},{"hours",p[5]},
            {"fee",atof(p[6].c_str())}
        });
    }
    reverse(rows.begin(),rows.end());
    return rows;
}
double rateFor(const string& type) { return type=="Motorcycle" ? 50.0 : 100.0; }

json dashboard() {
    auto active=loadActive(); auto history=historyRows();
    vector<bool> used(slotCount,false);
    for(auto& r:active) {
        try { int n=stoi(r.slot); if(n>=1 && n<=slotCount) used[n-1]=true; } catch(...) {}
    }
    int occupied=count(used.begin(),used.end(),true);
    double revenue=0;
    for(auto& h:history) revenue += h["fee"].get<double>();
    json slots=json::array();
    for(int i=0;i<slotCount;i++)
        slots.push_back({{"id",i+1},{"status",used[i]?"occupied":"available"}});
    json recent=json::array();
    for(size_t i=0;i<min<size_t>(history.size(),6);i++) recent.push_back(history[i]);
    return {
        {"totalSlots",slotCount},{"occupied",occupied},
        {"available",slotCount-occupied},{"revenue",revenue},
        {"activeVehicles",active.size()},{"slots",slots},
        {"active", [&](){json a=json::array();for(auto&r:active)a.push_back(recordJson(r));return a;}()},
        {"recent",recent},{"historyCount",history.size()}
    };
}
void cors(httplib::Response& res) {
    res.set_header("Access-Control-Allow-Origin","*");
    res.set_header("Access-Control-Allow-Headers","Content-Type, Authorization");
    res.set_header("Access-Control-Allow-Methods","GET, POST, OPTIONS");
}
int main() {
    filesystem::create_directories(DATA_DIR);
    ensureHistory();
    loadSettings();
    httplib::Server server;
    server.set_pre_routing_handler([](const httplib::Request&, httplib::Response& res) {
        cors(res); return httplib::Server::HandlerResponse::Unhandled;
    });
    server.Options(R"(.*)",[](const httplib::Request&,httplib::Response& res){cors(res);res.status=204;});
    server.Get("/api/health",[](const httplib::Request&,httplib::Response& res){
        res.set_content(R"({"status":"ok","service":"Smart Parking C++ API"})","application/json");
    });
    server.Post("/api/login",[](const httplib::Request& req,httplib::Response& res){
        try {
            auto body=json::parse(req.body);
            if(trim(body.value("username",string("")))!=ADMIN_USER || body.value("password",string(""))!=ADMIN_PASS) {
                res.status=401;res.set_content(R"({"error":"Wrong username or password."})","application/json");return;
            }
            string token=newToken();
            { lock_guard<mutex> lock(dataMutex); sessions.insert(token); }
            res.set_content(json({{"token",token},{"username",ADMIN_USER}}).dump(),"application/json");
        } catch(...) {res.status=400;res.set_content(R"({"error":"Invalid request data."})","application/json");}
    });
    server.Post("/api/logout",secured([](const httplib::Request& req,httplib::Response& res){
        lock_guard<mutex> lock(dataMutex); sessions.erase(bearerToken(req));
        res.set_content(R"({"message":"Logged out."})","application/json");
    }));
    server.Post("/api/settings",secured([](const httplib::Request& req,httplib::Response& res){
        lock_guard<mutex> lock(dataMutex);
        try {
            auto body=json::parse(req.body);
            int n=body.at("totalSlots").get<int>();
            if(n<1||n>MAX_SLOTS){res.status=400;res.set_content(R"({"error":"Slots must be between 1 and 200."})","application/json");return;}
            for(auto&r:loadActive()) {
                int used=0; try{used=stoi(r.slot);}catch(...){}
                if(used>n){res.status=409;res.set_content(json({{"error","Slot "+r.slot+" is occupied. Check out that vehicle first."}}).dump(),"application/json");return;}
            }
            if(!saveSettings(n)){res.status=500;res.set_content(R"({"error":"Could not save settings."})","application/json");return;}
            slotCount=n;
            res.set_content(json({{"totalSlots",slotCount}}).dump(),"application/json");
        } catch(...) {res.status=400;res.set_content(R"({"error":"Invalid request data."})","application/json");}
    }));
    server.Get("/api/dashboard",secured([](const httplib::Request&,httplib::Response& res){
        lock_guard<mutex> lock(dataMutex); res.set_content(dashboard().dump(),"application/json");
    }));
    server.Get("/api/vehicles",secured([](const httplib::Request&,httplib::Response& res){
        lock_guard<mutex> lock(dataMutex); json a=json::array();
        for(auto&r:loadActive()) a.push_back(recordJson(r));
        res.set_content(a.dump(),"application/json");
    }));
    server.Get("/api/history",secured([](const httplib::Request&,httplib::Response& res){
        lock_guard<mutex> lock(dataMutex);
        json rows=json::array();
        for(auto& row:historyRows()) rows.push_back(row);
        res.set_content(rows.dump(),"application/json");
    }));
    server.Get("/api/search",secured([](const httplib::Request& req,httplib::Response& res){
        lock_guard<mutex> lock(dataMutex);
        string q=req.has_param("registration")?trim(req.get_param_value("registration")):"";
        json found=json::array();
        for(auto&r:loadActive()) if(r.reg.find(q)!=string::npos) {
            auto x=recordJson(r); x["state"]="Parked"; found.push_back(x);
        }
        for(auto&r:historyRows()) if(r["registration"].get<string>().find(q)!=string::npos) {
            r["state"]="Exited"; found.push_back(r);
        }
        res.set_content(found.dump(),"application/json");
    }));
    server.Post("/api/entry",secured([](const httplib::Request& req,httplib::Response& res){
        lock_guard<mutex> lock(dataMutex);
        try {
            auto body=json::parse(req.body);
            string reg=trim(csvSafe(body.value("registration",string(""))));
            string type=body.value("type",string("Car"));
            if(reg.empty()) {res.status=400;res.set_content(R"({"error":"Registration number is required."})","application/json");return;}
            if(type!="Car" && type!="Motorcycle") {res.status=400;res.set_content(R"({"error":"Select a valid vehicle type."})","application/json");return;}
            auto active=loadActive();
            for(auto&r:active) if(r.reg==reg) {res.status=409;res.set_content(R"({"error":"This vehicle is already parked."})","application/json");return;}
            vector<bool> used(slotCount,false);
            for(auto&r:active) try {int n=stoi(r.slot);if(n>=1&&n<=slotCount)used[n-1]=true;}catch(...){}
            int slot=-1; for(int i=0;i<slotCount;i++)if(!used[i]){slot=i+1;break;}
            if(slot==-1){res.status=409;res.set_content(R"({"error":"Parking is full. No slot is available."})","application/json");return;}
            VehicleRecord r{reg,type,to_string(slot),nowText(),nowEpoch()};
            active.push_back(r);saveActive(active);
            res.set_content(json({{"message","Vehicle checked in successfully."},{"record",recordJson(r)}}).dump(),"application/json");
        } catch(...) {res.status=400;res.set_content(R"({"error":"Invalid request data."})","application/json");}
    }));
    server.Post("/api/exit",secured([](const httplib::Request& req,httplib::Response& res){
        lock_guard<mutex> lock(dataMutex);
        try {
            auto body=json::parse(req.body); string reg=trim(body.value("registration",string("")));
            auto active=loadActive(); auto it=find_if(active.begin(),active.end(),[&](auto&r){return r.reg==reg;});
            if(it==active.end()){res.status=404;res.set_content(R"({"error":"No active parking record found."})","application/json");return;}
            VehicleRecord r=*it; long long seconds=max(0LL,nowEpoch()-r.entryEpoch);
            int hours=max(1,static_cast<int>((seconds+3599)/3600));
            double fee=hours*rateFor(r.type); string exit=nowText();
            ofstream f(HISTORY_FILE,ios::app);
            f<<csvSafe(r.reg)<<','<<r.type<<','<<r.slot<<','<<r.entry<<','
             <<exit<<','<<hours<<','<<fixed<<setprecision(2)<<fee<<'\n';
            active.erase(it);saveActive(active);
            res.set_content(json({{"message","Vehicle checked out. Payment recorded."},
                {"bill",{{"registration",r.reg},{"type",r.type},{"slot",r.slot},
                {"entry",r.entry},{"exit",exit},{"hours",hours},
                {"hourlyRate",rateFor(r.type)},{"fee",fee}}}}).dump(),"application/json");
        } catch(...) {res.status=400;res.set_content(R"({"error":"Invalid request data."})","application/json");}
    }));
    const char* portValue = getenv("PORT");
    int port = portValue ? stoi(portValue) : 8080;
    cout<<"Smart Parking C++ API running on port "<<port<<"\n";
    cout<<"Keep this terminal open while using the website.\n";
    if (!server.listen("0.0.0.0",port)) {
        cerr<<"Failed to listen on port "<<port<<"\n";
        return 1;
    }
}
