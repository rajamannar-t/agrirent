package in.agrisync.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;

import java.util.*;

/**
 * Client for OpenRouteService driving-car distance matrix API.
 * Falls back to calibrated rural road-distance Haversine estimate when API key is unset or unreachable.
 */
@Service
public class OpenRouteServiceClient {

    private static final Logger log = LoggerFactory.getLogger(OpenRouteServiceClient.class);
    private static final double ROAD_WINDING_FACTOR = 1.28;

    public record GeoPoint(Long id, double lat, double lng) {}
    public record DistanceResult(double distanceKm, int durationMinutes, String source) {}

    private final RestClient restClient;
    private final String apiKey;
    private final String baseUrl;

    public OpenRouteServiceClient(
            @Value("${agrisync.ors.api-key:}") String apiKey,
            @Value("${agrisync.ors.base-url:https://api.openrouteservice.org/v2/matrix/driving-car}") String baseUrl
    ) {
        this.restClient = RestClient.create();
        this.apiKey = apiKey == null ? "" : apiKey.trim();
        this.baseUrl = baseUrl;
    }

    public Map<Long, DistanceResult> getMatrix(double originLat, double originLng, List<GeoPoint> targets) {
        Map<Long, DistanceResult> results = new HashMap<>();
        if (targets.isEmpty()) {
            return results;
        }

        if (!apiKey.isEmpty() && !apiKey.startsWith("CHANGE_ME")) {
            try {
                List<List<Double>> locations = new ArrayList<>();
                locations.add(List.of(originLng, originLat));
                List<Integer> destIdx = new ArrayList<>();
                for (int i = 0; i < targets.size(); i++) {
                    GeoPoint pt = targets.get(i);
                    locations.add(List.of(pt.lng(), pt.lat()));
                    destIdx.add(i + 1);
                }

                Map<String, Object> body = Map.of(
                        "locations", locations,
                        "sources", List.of(0),
                        "destinations", destIdx,
                        "metrics", List.of("distance", "duration"),
                        "units", "km"
                );

                @SuppressWarnings("unchecked")
                Map<String, Object> resp = restClient.post()
                        .uri(baseUrl)
                        .header("Authorization", apiKey)
                        .contentType(MediaType.APPLICATION_JSON)
                        .body(body)
                        .retrieve()
                        .body(Map.class);

                if (resp != null && resp.containsKey("distances") && resp.containsKey("durations")) {
                    @SuppressWarnings("unchecked")
                    List<List<Number>> distances = (List<List<Number>>) resp.get("distances");
                    @SuppressWarnings("unchecked")
                    List<List<Number>> durations = (List<List<Number>>) resp.get("durations");
                    for (int i = 0; i < targets.size(); i++) {
                        double km = Math.round(distances.get(0).get(i).doubleValue() * 10.0) / 10.0;
                        int mins = Math.max(4, (int) Math.round(durations.get(0).get(i).doubleValue() / 60.0));
                        results.put(targets.get(i).id(), new DistanceResult(km, mins, "openrouteservice"));
                    }
                    return results;
                }
            } catch (Exception ex) {
                log.warn("OpenRouteService request failed, using road-distance fallback: {}", ex.getMessage());
            }
        }

        for (GeoPoint target : targets) {
            double km = estimateRoadKm(originLat, originLng, target.lat(), target.lng());
            int mins = Math.max(4, (int) Math.round((km / 32.0) * 60.0));
            results.put(target.id(), new DistanceResult(km, mins, "road_estimate"));
        }
        return results;
    }

    public static double estimateRoadKm(double lat1, double lng1, double lat2, double lng2) {
        double r = 6371.0;
        double dLat = Math.toRadians(lat2 - lat1);
        double dLng = Math.toRadians(lng2 - lng1);
        double a = Math.sin(dLat / 2) * Math.sin(dLat / 2)
                + Math.cos(Math.toRadians(lat1)) * Math.cos(Math.toRadians(lat2))
                * Math.sin(dLng / 2) * Math.sin(dLng / 2);
        double c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
        return Math.round(r * c * ROAD_WINDING_FACTOR * 10.0) / 10.0;
    }
}
